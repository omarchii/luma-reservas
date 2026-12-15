import { expect, test, type Page } from '@playwright/test';
import { COACH_CLASES, DUENA, datosClases, enClases, visit } from './helpers';

// El contrato con el Inicio (spec 6.2): una dirección del Inicio abre esa clase; una clase que no ve abre el día; una
// fecha inválida, hoy. Las vistas aún están vacías: se mira su marca (`data-vista`), que cada tarea conserva.
const EQUIS = 'Cerrar y regresar a la pantalla anterior';
const dondeEstas = (page: Page) => page.getByRole('navigation', { name: 'Dónde estás' });

/**
 * Anota cada cambio de la cabecera de celular (la ✕ o la campana) y de «dónde estás» desde el primer pintado. Mientras el
 * HTML sigue llegando, espera a que «dónde estás» (lo primero de `<main>`) esté entero: ya llegó lo que va después de él.
 */
async function anotarArmazon(page: Page) {
  await page.addInitScript((equis) => {
    const vistos: string[] = [];
    Object.assign(window, { __armazon: vistos });
    const mirar = () => {
      const cabecera = document.querySelector('header');
      const primero = document.querySelector('main')?.firstElementChild;
      if (!cabecera || !primero) return;
      const nav = document.querySelector('nav[aria-label="Dónde estás"]');
      if (nav && !nav.nextElementSibling && document.readyState === 'loading') return;
      const migas = nav?.textContent ?? 'sin migas';
      const s = `${cabecera.querySelector(`[aria-label="${equis}"]`) ? 'equis' : 'campana'} · ${migas}`;
      if (vistos.at(-1) !== s) vistos.push(s);
    };
    new MutationObserver(mirar).observe(document, { childList: true, subtree: true, characterData: true });
  }, EQUIS);
  return () => page.evaluate(() => (window as unknown as { __armazon: string[] }).__armazon);
}

/** Navega dentro de la app como una liga (`push`), sin volver a cargar. */
const navegar = (page: Page, ruta: string) =>
  page.evaluate((r) => (window as unknown as { next: { router: { push: (r: string) => void } } }).next.router.push(r), ruta);

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });

  test('Clases sale en el menú y abre el día de hoy', async ({ page }) => {
    const d = datosClases();
    await visit(page, '/panel');
    await page.getByRole('link', { name: 'Clases', exact: true }).first().click();
    await expect(page).toHaveURL(/\/panel\/clases$/);
    await expect(page.locator('[data-vista="dia"]')).toHaveAttribute('data-dia', d.hoy);
  });

  test('una dirección del Inicio abre esa clase en su día', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
    await expect(page.locator('[data-vista="clase"]')).toHaveAttribute('data-clase', d.lista.id);
    await expect(page.locator('[data-vista="dia"]')).toHaveAttribute('data-dia', d.lista.dia);
  });

  test('una clase con el día equivocado lleva a su día', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.visto.dia, clase: d.lista.id }));
    await expect(page).toHaveURL(new RegExp(`dia=${d.lista.dia}&clase=${d.lista.id}`));
  });

  test('una fecha inválida abre hoy; un id raro, solo el día', async ({ page }) => {
    const d = datosClases();
    await visit(page, '/panel/clases?dia=2026-02-31&clase=nada');
    await expect(page.locator('[data-vista="dia"]')).toHaveAttribute('data-dia', d.hoy);
    await expect(page.locator('[data-vista="clase"]')).toHaveCount(0);
  });

  test('la semana: solo en computadora; en celular sigue el día', async ({ page }, info) => {
    const d = datosClases();
    await visit(page, enClases({ semana: d.lunes }));
    if (info.project.name === 'computadora') await expect(page.locator('[data-vista="semana"]')).toHaveAttribute('data-semana', d.lunes);
    else await expect(page.locator('[data-vista="semana"]')).toBeHidden();
  });

  test('llegando directo a una clase, cerrarla deja el día y Atrás no la vuelve a abrir (contrato de A5)', async ({ page }, info) => {
    const d = datosClases();
    await visit(page, '/panel');
    await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
    await expect(page.locator('[data-vista="clase"]')).toHaveAttribute('data-clase', d.lista.id);
    // En celular, la ✕; en computadora, el primer paso de «dónde estás». Los dos llaman `cerrarClase` (replace al día).
    if (info.project.name === 'telefono') await page.getByRole('button', { name: EQUIS }).click();
    else await dondeEstas(page).getByRole('link', { name: 'Clases', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/panel/clases\\?dia=${d.lista.dia}$`));
    await expect(page.locator('[data-vista="clase"]')).toHaveCount(0);
    await page.goBack();
    await expect(page).toHaveURL(/\/panel$/);
  });

  test('con una clase abierta desde el día, otra que abre un aviso se cierra al día, no a la primera', async ({ page }, info) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.pasado.dia }));
    const clase = page.locator('[data-vista="clase"]');
    await page.locator(`[data-vista="dia"] a[href*="clase=${d.pasado.ocho.id}"]`).click();
    await expect(clase).toHaveAttribute('data-clase', d.pasado.ocho.id);
    await navegar(page, enClases({ dia: d.pasado.dia, clase: d.pasado.nueve.id })); // como la campana: entra al historial
    await expect(page).toHaveURL(new RegExp(`clase=${d.pasado.nueve.id}$`));
    await expect(clase).toHaveAttribute('data-clase', d.pasado.nueve.id);
    if (info.project.name === 'telefono') await page.getByRole('button', { name: EQUIS }).click();
    else await dondeEstas(page).getByRole('link', { name: 'Clases', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/panel/clases\\?dia=${d.pasado.dia}$`));
    await expect(clase).toHaveCount(0);
  });

  test('la entrada directa sale bien desde el HTML del servidor: la ✕ sin campana y «Clases › La clase»', async ({ page }) => {
    const d = datosClases();
    const con = await (await page.request.get(enClases({ dia: d.lista.dia, clase: d.lista.id }))).text();
    expect(con).toContain(`aria-label="${EQUIS}"`);
    expect(con).toMatch(/aria-label="Dónde estás"[\s\S]*>La clase</);
    const sin = await (await page.request.get(enClases({ dia: d.lista.dia }))).text();
    expect(sin).not.toContain(`aria-label="${EQUIS}"`);
    expect(sin).not.toContain('aria-label="Dónde estás"');
  });

  test('de la provisional a la de la pantalla no hay brinco: la ✕ y las migas están desde el principio', async ({ page }) => {
    const d = datosClases();
    const vistos = await anotarArmazon(page);
    await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
    // La última ya trae el nombre de la clase («Jueves 8 AM»).
    await expect.poll(async () => (await vistos()).at(-1) ?? '').toMatch(/[AP]M$/);
    const v = await vistos();
    expect(v, v.join(' | ')).toHaveLength(2); // «La clase» y luego su nombre («Jueves 8 AM»); nunca la campana ni sin migas
    expect(v[0]).toBe('equis · ClasesLa clase');
    expect(v[1]).toMatch(/^equis · Clases\S+ \d{1,2}(:\d{2})? [AP]M$/);
  });

  test('cerrar la clase no vuelve a montar el día, y al ir a otra pantalla no queda la ✕ ni «dónde estás»', async ({ page }, info) => {
    const d = datosClases();
    const cerrar = () =>
      info.project.name === 'telefono' ? page.getByRole('button', { name: EQUIS }).click() : dondeEstas(page).getByRole('link', { name: 'Clases', exact: true }).click();
    await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
    await page.locator('[data-vista="dia"]').evaluate((el) => el.setAttribute('data-marca-de-prueba', 'la misma'));
    await cerrar();
    await expect(page.locator('[data-vista="clase"]')).toHaveCount(0);
    await expect(page.locator('[data-vista="dia"]')).toHaveAttribute('data-marca-de-prueba', 'la misma');
    await expect(page.getByRole('button', { name: EQUIS })).toHaveCount(0);
    await expect(dondeEstas(page)).toHaveCount(0);
    await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
    // Alumnas: tarea 5, ya tiene pantalla: en celular Gerencia tiene cinco partes y Cuenta pasa a «Más» (barraDe).
    if (info.project.name === 'telefono') {
      await page.getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name: 'Más' }).click();
      await page.getByRole('navigation', { name: 'Más secciones' }).getByRole('link', { name: /Tu cuenta$/ }).click();
    } else {
      // En computadora, la foto de abajo del menú (sin renglón «Cuenta»; crítica 1, 2026-12-15).
      await page.getByRole('link', { name: /, tu cuenta$/ }).click();
    }
    await expect(page).toHaveURL(/\/panel\/cuenta$/);
    await expect(page.getByRole('button', { name: EQUIS })).toHaveCount(0);
    await expect(dondeEstas(page)).toHaveCount(0);
  });

  test('si la pantalla no se pudo leer: «Intentar de nuevo», y cerrar la clase lleva al día y quita el error', async ({ page }, info) => {
    const d = datosClases();
    await visit(page, `${enClases({ dia: d.lista.dia, clase: d.lista.id })}&fallar=ventana`);
    const titulo = page.getByRole('heading', { name: 'No pudimos cargar las clases' });
    await expect(titulo).toBeVisible();
    await page.getByRole('button', { name: 'Intentar de nuevo' }).click();
    await expect(page.getByRole('button', { name: 'Intentar de nuevo' })).toBeEnabled();
    await expect(titulo).toBeVisible(); // sigue fallando
    if (info.project.name === 'telefono') await page.getByRole('button', { name: EQUIS }).click();
    else await dondeEstas(page).getByRole('link', { name: 'Clases', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/panel/clases\\?dia=${d.lista.dia}$`));
    await expect(titulo).toHaveCount(0);
    await expect(page.locator('[data-vista="dia"]')).toHaveAttribute('data-dia', d.lista.dia);
    await expect(page.getByRole('button', { name: EQUIS })).toHaveCount(0);
  });

  test('«Ver como» Coach Clases: Clases se ve como ella la ve', async ({ page }, info) => {
    // La cookie de «Ver como» es de cada pestaña de prueba; basta un tamaño (como `cuenta.spec.ts`).
    test.skip(info.project.name !== 'computadora', 'Solo computadora');
    const d = datosClases();
    await visit(page, '/panel/usuarios');
    await page.getByRole('link', { name: /Coach Clases/ }).click();
    await page.getByRole('button', { name: 'Ver el panel como Coach Clases' }).click();
    await expect(page).toHaveURL(/\/panel$/);
    const banner = page.getByRole('region', { name: 'Ver como' });
    try {
      await visit(page, enClases({ dia: d.tarde.dia, clase: d.tarde.id }));
      await expect(page.locator('[data-vista="clase"]')).toHaveCount(0);
      await expect(page.locator('[data-vista="dia"]')).toHaveAttribute('data-dia', d.tarde.dia);
      await expect(page.getByRole('link', { name: 'Mis clases', exact: true }).first()).toBeAttached();
    } finally {
      await banner.getByRole('button', { name: 'Volver a mi panel' }).click();
      await expect(banner).toHaveCount(0);
    }
  });
});

test.describe('Coach de Clases', () => {
  test.use({ storageState: COACH_CLASES });

  test('dice «Mis clases» y una clase que no ve abre solo el día', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.tarde.dia, clase: d.tarde.id }));
    await expect(page.locator('[data-vista="clase"]')).toHaveCount(0);
    await expect(page.locator('[data-vista="dia"]')).toHaveAttribute('data-dia', d.tarde.dia);
    await expect(page.getByRole('link', { name: 'Mis clases', exact: true }).first()).toBeAttached();
    // La provisional se quita: «ya miré y no hay».
    await expect(page.getByRole('button', { name: EQUIS })).toHaveCount(0);
    await expect(dondeEstas(page)).toHaveCount(0);
  });

  test('con un aviso viejo de una clase que ya no ve, abrir otra entra al historial: Atrás deja el día, no la saca de Clases', async ({ page }) => {
    const d = datosClases();
    await visit(page, '/panel');
    await visit(page, enClases({ dia: d.lista.dia, clase: d.aTiempo.id }));
    const clase = page.locator('[data-vista="clase"]');
    await expect(clase).toHaveCount(0);
    await page.locator(`[data-vista="dia"] a[href*="clase=${d.lista.id}"]`).click();
    await expect(clase).toHaveAttribute('data-clase', d.lista.id);
    await page.goBack();
    await expect(clase).toHaveCount(0);
    await expect(page).toHaveURL(/\/panel\/clases\?/);
    await expect(page.locator('[data-vista="dia"]')).toHaveAttribute('data-dia', d.lista.dia);
  });
});

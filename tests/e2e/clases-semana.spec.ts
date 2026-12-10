import { expect, test, type Page } from '@playwright/test';
import { COACH_CLASES, DUENA, datosClases, enClases, revisarAccesibilidad, visit, type DatosClases } from './helpers';

const semana = (page: Page) => page.locator('[data-vista="semana"]');
const tarjeta = (page: Page, dia: string) => semana(page).locator(`[data-dia="${dia}"]`);
const mas = (f: string, k: number) => new Date(Date.parse(`${f}T12:00:00Z`) + k * 86_400_000).toISOString().slice(0, 10);
const lunesDe = (f: string) => mas(f, -((new Date(`${f}T12:00:00Z`).getUTCDay() + 6) % 7));
const cuenta = (k: number, uno: string, varios: string) => (k === 1 ? `1 ${uno}` : `${k} ${varios}`);
/** «8 clases · llegaron 30 de 32 · 2 faltaron» (o «Diste …»), con los totales de la base (las pruebas no importan de `src`). */
const resumenPasado = (t: DatosClases['pasado']['semana']['todas'], inicio: '' | 'Diste ') =>
  `${inicio}${cuenta(t.clases, 'clase', 'clases')} · llegaron ${t.reservas - t.faltas} de ${t.reservas}${t.faltas > 0 ? ` · ${cuenta(t.faltas, 'faltó', 'faltaron')}` : ''}`;

/** Nada se sale de su tarjeta ni de la semana, y la hora no se encima con sus círculos. */
async function nadaCortado(page: Page) {
  const fallas = await semana(page).evaluate((raiz) => {
    const malas: string[] = [];
    const dentro = (a: DOMRect, b: DOMRect) => a.left >= b.left - 0.6 && a.right <= b.right + 0.6;
    const ancho = raiz.getBoundingClientRect();
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth) malas.push('la página se desliza a lo ancho');
    for (const t of raiz.querySelectorAll<HTMLElement>('[data-dia]')) {
      const caja = t.getBoundingClientRect();
      if (!dentro(caja, ancho)) malas.push(`${t.dataset.dia}: se sale de la semana`);
      for (const el of t.querySelectorAll<HTMLElement>('a, button, p, b, span, i')) {
        const r = el.getBoundingClientRect();
        if (r.width > 1 && r.height > 1 && !dentro(r, caja)) malas.push(`${t.dataset.dia}: se sale «${el.textContent?.slice(0, 24)}»`);
      }
      for (const a of t.querySelectorAll('a')) {
        const hora = a.querySelector('b')?.getBoundingClientRect();
        const figura = a.querySelector('[role="img"]')?.getBoundingClientRect();
        if (hora && figura && hora.right > figura.left + 0.6 && hora.bottom > figura.top + 0.6) malas.push(`${t.dataset.dia}: «${a.getAttribute('aria-label')}» encimada`);
      }
    }
    return malas;
  });
  expect(fallas).toEqual([]);
}

test.beforeEach(({}, info) => test.skip(info.project.name !== 'computadora', 'La semana es de computadora.'));

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });

  test('esta semana: la foto, hoy marcado, la clase de la lista y volver al día', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ semana: d.lunes }));
    await expect(semana(page).getByText('Esta semana', { exact: true })).toBeVisible();
    await expect(semana(page).getByRole('button', { name: 'Volver a esta semana' })).toHaveCount(0);
    await expect(semana(page).locator('[aria-current="date"]')).toHaveCount(1);
    await expect(tarjeta(page, d.hoy)).toHaveAttribute('aria-current', 'date');
    await expect(tarjeta(page, d.lista.dia).getByRole('link', { name: new RegExp(`^${d.lista.etiqueta}`) })).toBeVisible();
    await revisarAccesibilidad(page);
    await semana(page).getByRole('radio', { name: 'Día' }).click();
    await expect(page).toHaveURL(new RegExp(`[?&]dia=${d.hoy}`));
    await expect(semana(page)).toHaveCount(0);
  });

  test('un día que no ven: «Se abre el …» y «Abrir ya»; los huecos', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ semana: lunesDe(d.sinAbrir.dia) }));
    await expect(tarjeta(page, d.sinAbrir.dia)).toContainText('Se abre el');
    await expect(tarjeta(page, d.sinAbrir.dia).getByRole('button', { name: 'Abrir ya' })).toBeVisible();
    await revisarAccesibilidad(page);
    await visit(page, enClases({ semana: lunesDe(d.agregar.dia) }));
    await expect(tarjeta(page, d.agregar.dia).getByRole('button', { name: `Agregar una clase a las ${d.agregar.etiqueta}` })).toBeVisible();
  });

  // «Abrir ya toda la semana» y «Deshacer» van en `clases-semana-abrir.spec.ts`, en su proyecto, después de todas.

  test('la semana pasada: llegaron y faltaron, la leyenda y volver', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ semana: d.lunes }));
    await semana(page).getByRole('button', { name: 'La semana anterior' }).click();
    await expect(semana(page).getByText('La semana pasada', { exact: true })).toBeVisible();
    // Contra lo contado en la base al prepararla; las que llegaron son las reservas menos las faltas (spec 11).
    await expect(semana(page).getByText(resumenPasado(d.pasado.semana.todas, ''), { exact: true })).toBeVisible();
    await expect(tarjeta(page, d.pasado.dia)).toContainText('4 llegaron · 1 faltó');
    await expect(semana(page).getByText('Lugar sin reservar')).toBeVisible();
    await expect(semana(page).getByRole('button', { name: /^(Agregar una clase|Abrir ya)/ })).toHaveCount(0);
    await revisarAccesibilidad(page);
    await semana(page).getByRole('button', { name: 'Volver a esta semana' }).click();
    await expect(semana(page).getByText('Esta semana', { exact: true })).toBeVisible();
  });

  test('hacia adelante, hasta lo armado', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ semana: lunesDe(d.armadoHasta) }));
    await expect(semana(page).getByRole('button', { name: 'La semana que sigue' })).toBeDisabled();
    await expect(semana(page).getByRole('button', { name: 'La semana anterior' })).toBeEnabled();
  });

  test('sin lugar (1024 con el menú abierto) no va la foto de la coach', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await visit(page, enClases({ semana: datosClases().lunes }));
    await expect(semana(page).locator('[data-foto-coach]').first()).toBeHidden();
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(semana(page).locator('[data-foto-coach]').first()).toBeVisible();
  });

  for (const letra of ['normal', 'grande', 'mas-grande'] as const)
    test(`nada cortado ni encimado, con la letra «${letra}»`, async ({ page }) => {
      const d = datosClases();
      for (const lunes of [d.lunes, lunesDe(d.sinAbrir.dia), mas(d.lunes, -7)]) {
        await visit(page, enClases({ semana: lunes }));
        // La letra es de cada cuenta (Cuenta › Letra): aquí solo se cambia en la página, para no tocar la de la dueña.
        await page.evaluate((l) => document.documentElement.setAttribute('data-letra', l), letra);
        for (const width of [1024, 1280, 1440]) {
          await page.setViewportSize({ width, height: 900 });
          await nadaCortado(page);
        }
      }
    });

  test('sin poder leer', async ({ page }) => {
    await visit(page, `${enClases({ semana: datosClases().lunes })}&fallar=semana`);
    await expect(semana(page).getByRole('alert')).toContainText('No pudimos cargar la semana');
  });
});

test.describe('Coach de Clases', () => {
  test.use({ storageState: COACH_CLASES });
  test('solo las suyas, «Das …», sin huecos ni abrir', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ semana: d.lunes }));
    await expect(semana(page).getByText(/^Das \d+ clases?/)).toBeVisible();
    await expect(tarjeta(page, d.tarde.dia).getByRole('link', { name: new RegExp(`^${d.tarde.etiqueta}`) })).toHaveCount(0);
    await expect(semana(page).getByRole('button', { name: /^(Agregar una clase|Abrir ya)/ })).toHaveCount(0);
    await expect(semana(page).getByText('Tus clases').first()).toBeVisible();
  });
  test('la semana pasada: «Diste …» con sus totales', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ semana: mas(d.lunes, -7) }));
    await expect(semana(page).getByText(resumenPasado(d.pasado.semana.coach, 'Diste '), { exact: true })).toBeVisible();
  });
});

import { expect, test, type Page } from '@playwright/test';
import { COACH_CLASES, DUENA, datosClases, enClases, revisarAccesibilidad, visit, type DatosClases } from './helpers';

const semana = (page: Page) => page.locator('[data-vista="semana"]');
const tarjeta = (page: Page, dia: string) => semana(page).locator(`[data-dia="${dia}"]`);
const mas = (f: string, k: number) => new Date(Date.parse(`${f}T12:00:00Z`) + k * 86_400_000).toISOString().slice(0, 10);
const lunesDe = (f: string) => mas(f, -((new Date(`${f}T12:00:00Z`).getUTCDay() + 6) % 7));
const dia = (page: Page) => page.locator('[data-vista="dia"]');
const verPor = (page: Page, cual: 'Día' | 'Semana') => semana(page).getByRole('radio', { name: cual });
/** Lo que entra (`Entra`, un día tras otro) ya en su lugar. */
const yaLlego = (page: Page) =>
  page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations === 1).map((a) => a.finished.catch(() => undefined))));
/** Lo que se lee al ir a otra pantalla de Clases espera hasta `soltar`: así se mira lo de en medio sin depender de la prisa. */
async function detener(page: Page) {
  let soltar = () => {};
  const espera = new Promise<void>((ok) => (soltar = ok));
  await page.route('**/panel/clases**', async (r) => {
    await espera;
    await r.continue();
  });
  return () => soltar();
}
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
    // «Sin abrir» en la cabeza; tocar una de sus clases pregunta «¿Abrir solo esta clase?» y la ✕ la cierra (crítica 1, F1).
    await expect(tarjeta(page, d.sinAbrir.dia).getByRole('link', { name: /^Ver el .+, sin abrir$/ })).toContainText('Sin abrir');
    const renglon = tarjeta(page, d.sinAbrir.dia).getByRole('link', { name: /, sin abrir$/ }).filter({ hasNotText: 'Sin abrir' }).first();
    await renglon.click();
    const h = page.getByRole('dialog', { name: '¿Abrir solo esta clase?' });
    await expect(h.getByRole('button', { name: 'Ver la clase' })).toBeVisible();
    await h.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(h).toBeHidden();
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
    // El botón se fue: el foco pasa al título, que ya dice la de hoy.
    await expect(semana(page).getByRole('heading', { level: 1 })).toBeFocused();
  });

  test('lo cerrado: la tarde y el día dicen solo «Cerrado», una vez, y llevan a ese día', async ({ page }) => {
    const { cerradoTarde, cerradoTodo } = datosClases();
    await visit(page, enClases({ semana: lunesDe(cerradoTarde.dia) }));
    const tarde = tarjeta(page, cerradoTarde.dia);
    const cerrado = tarde.getByRole('link', { name: `Cerrado el ${cerradoTarde.nombre} en la tarde`, exact: true });
    await expect(cerrado).toHaveText('Cerrado');
    await expect(tarde.getByRole('link', { name: / PM/ })).toHaveCount(0);
    await expect(tarde.getByRole('button', { name: /^Agregar/ })).toHaveCount(0);
    // La mañana sigue igual, con la que se canceló sola.
    await expect(tarde.getByRole('link', { name: `${cerradoTarde.cancelada.etiqueta}, cancelada` })).toBeVisible();
    await revisarAccesibilidad(page);
    await cerrado.click();
    await expect(page).toHaveURL(new RegExp(`[?&]dia=${cerradoTarde.dia}$`));
    await expect(dia(page).getByRole('button', { name: 'Volver a abrir la tarde' })).toBeVisible();

    await visit(page, enClases({ semana: lunesDe(cerradoTodo.dia) }));
    const todo = tarjeta(page, cerradoTodo.dia);
    await expect(todo.getByText('Cerrado', { exact: true })).toHaveCount(1);
    await expect(todo.getByText(/Cancelada|Sin clases|Agregar/)).toHaveCount(0);
    await todo.getByRole('link', { name: `Cerrado el ${cerradoTodo.nombre}`, exact: true }).click();
    await expect(dia(page).getByRole('button', { name: 'Volver a abrir el día' })).toBeVisible();
  });

  test('tocar una clase: la pista ya marca «Día» mientras llega, y Atrás deja la semana', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ semana: d.lunes }));
    const soltar = await detener(page);
    await tarjeta(page, d.lista.dia).getByRole('link', { name: new RegExp(`^${d.lista.etiqueta}`) }).click();
    await expect(verPor(page, 'Día')).toBeChecked();
    soltar();
    await expect(page.locator('[data-vista="clase"]')).toHaveAttribute('data-clase', d.lista.id);
    await expect(dia(page)).toHaveAttribute('data-dia', d.lista.dia);
    await page.goBack();
    await expect(semana(page)).toHaveAttribute('data-semana', d.lunes);
  });

  test('ir a la que sigue y enseguida regresar: la pista no brinca a «Día»; con las flechas no cambia de pantalla', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ semana: d.lunes }));
    const soltar = await detener(page);
    await semana(page).getByRole('button', { name: 'La semana que sigue' }).click();
    await expect(semana(page).getByText('La semana que sigue', { exact: true })).toBeVisible();
    await semana(page).getByRole('button', { name: 'La semana anterior' }).click();
    await expect(semana(page).getByText('Esta semana', { exact: true })).toBeVisible();
    await expect(verPor(page, 'Semana')).toBeChecked();
    soltar();
    await expect(page).toHaveURL(new RegExp(`semana=${d.lunes}`));
    await verPor(page, 'Semana').focus();
    await page.keyboard.press('ArrowLeft');
    await expect(verPor(page, 'Día')).toBeFocused();
    await expect(verPor(page, 'Semana')).toBeChecked();
    await expect(semana(page)).toBeVisible();
  });

  test('agregar desde un hueco: el foco va a la clase nueva o a su día, y no se pierde', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ semana: lunesDe(d.agregar.dia) }));
    const suDia = tarjeta(page, d.agregar.dia);
    const hueco = suDia.getByRole('button', { name: `Agregar una clase a las ${d.agregar.etiqueta}` });
    await hueco.focus();
    await page.keyboard.press('Enter');
    const hoja = page.getByRole('dialog', { name: 'Agregar una clase' });
    await hoja.getByRole('button', { name: 'Agregar la clase con Andrea' }).click();
    const deshacer = page.getByRole('button', { name: 'Deshacer' });
    await expect(deshacer).toBeVisible();
    try {
      await expect(hoja).toBeHidden();
      await expect(hueco).toHaveCount(0);
      await expect(suDia.locator('a:focus')).toHaveCount(1);
    } finally {
      await deshacer.click();
      await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
    }
    await expect(hueco).toBeVisible();
  });

  test('«Agregar» al pie del día abre la hoja de ese día (crítica 1, F2·1)', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ semana: lunesDe(d.agregar.dia) }));
    const pie = tarjeta(page, d.agregar.dia).getByRole('button', { name: `Agregar una clase el ${d.agregar.nombre}` });
    await expect(pie).toHaveText('Agregar');
    await pie.click();
    const hoja = page.getByRole('dialog', { name: 'Agregar una clase' });
    await expect(hoja.locator('[data-boleto]')).toContainText(d.agregar.nombre.replace(/^./, (l) => l.toUpperCase()));
    await hoja.getByRole('button', { name: 'Cerrar' }).click();
    await expect(hoja).toBeHidden();
  });

  test('hacia adelante, hasta lo armado', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ semana: lunesDe(d.armadoHasta) }));
    await expect(semana(page).getByRole('button', { name: 'La semana que sigue' })).toBeDisabled();
    await expect(semana(page).getByRole('button', { name: 'La semana anterior' })).toBeEnabled();
  });

  test('sin lugar (1024 con el menú abierto) no va la foto de la coach', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    // Una semana de seis días, como el dibujo (`sem-pc`): de 712 tocan 112 a cada uno. Esta semana suele traer además un domingo
    // (la clase de las 23:47 de la preparación); con siete van de cuatro en cuatro, a 172 cada uno, y ahí la foto sí cabe.
    await visit(page, enClases({ semana: lunesDe(datosClases().cerradoTarde.dia) }));
    await expect(semana(page).locator('[data-dia]')).toHaveCount(6);
    await expect(semana(page).locator('[data-foto-coach]')).not.toHaveCount(0);
    await expect(semana(page).locator('[data-foto-coach]').first()).toBeHidden();
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(semana(page).locator('[data-foto-coach]').first()).toBeVisible();
  });

  for (const letra of ['normal', 'grande', 'mas-grande'] as const)
    test(`nada cortado ni encimado, con la letra «${letra}»`, async ({ page }) => {
      const d = datosClases();
      const semanas = new Set([d.lunes, lunesDe(d.sinAbrir.dia), lunesDe(d.cerradoTarde.dia), lunesDe(d.cerradoTodo.dia), mas(d.lunes, -7)]);
      for (const lunes of semanas) {
        await visit(page, enClases({ semana: lunes }));
        // La letra es de cada cuenta (Cuenta › Letra): aquí solo se cambia en la página, para no tocar la de la dueña.
        await page.evaluate((l) => document.documentElement.setAttribute('data-letra', l), letra);
        // Qué día dice «Se abre el …» cambia con el día en que corre: todos llevan el más largo.
        const seAbre = semana(page).locator('footer p span span');
        if (lunes === lunesDe(d.sinAbrir.dia)) await expect(seAbre.first()).toBeVisible();
        await seAbre.evaluateAll((els) => els.forEach((e) => (e.textContent = 'miércoles 28')));
        await yaLlego(page);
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

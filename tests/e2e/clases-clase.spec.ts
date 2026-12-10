import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { CLASES_E2E, COACH_CLASES, DUENA, RECEPCION, datosClases, enClases, nadaCortado, revisarAccesibilidad, visit } from './helpers';

// Una clase y pasar lista (plan de Hoy y Clases, B5), con los datos de B2 (`datosClases`).
const clase = (page: Page) => page.locator('[data-vista="clase"]');
/** «Clara C.», como `nombreCorto` (el nombre y la inicial del primer apellido). */
const corto = (n: string) => {
  const [nombre, apellido = ''] = n.split(' ');
  return apellido ? `${nombre} ${apellido.charAt(0)}.` : nombre;
};
const A = CLASES_E2E.alumnas;

/** Abre los tres puntos, lee sus opciones y los cierra: en computadora, el menú chico; en celular, la hoja que sube (p1-linea.js:98-114). */
async function tresPuntos(page: Page, info: TestInfo, etiqueta: string) {
  await clase(page).getByRole('button', { name: 'Más opciones de la clase' }).click();
  if (info.project.name === 'computadora') {
    const opciones = page.getByRole('menuitem');
    await expect(opciones.first()).toBeVisible();
    const textos = await opciones.allTextContents();
    await page.keyboard.press('Escape');
    await expect(opciones).toHaveCount(0);
    return textos;
  }
  // «La clase de las 8:00 AM» («de la 1:00 PM»).
  const hoja = page.getByRole('dialog', { name: new RegExp(`^La clase de las? ${etiqueta}$`) });
  await expect(hoja).toBeVisible();
  const textos = (await hoja.getByRole('button').allTextContents()).filter((s) => s && s !== 'Cerrar');
  await hoja.getByRole('button', { name: 'Cerrar' }).last().click(); // el de abajo; la ✕ se llama igual
  await expect(hoja).toHaveCount(0);
  return textos;
}

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });

  test('la lista: sus alumnas, la marca, la nota, la salud y los tres puntos', async ({ page }, info) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
    await expect(clase(page).getByRole('heading', { level: 2 })).toHaveText(d.lista.etiqueta);
    for (const n of [A.llego, A.sinMarcar, A.otra, A.conSalud]) await expect(clase(page).getByText(corto(n), { exact: true })).toBeVisible();
    await expect(clase(page).getByRole('listitem').filter({ hasText: corto(A.llego) })).toContainText('Llegó');
    await expect(clase(page).getByText(CLASES_E2E.nota)).toBeVisible();
    await expect(clase(page).getByText(CLASES_E2E.salud)).toBeVisible();
    // Ya empezó: no se mueve a otra hora.
    const opciones = await tresPuntos(page, info, d.lista.etiqueta);
    expect(opciones).toEqual(['Cambiar de coach', 'Cancelar la clase']);
    // Gerencia no da esta clase: ve la marca, no la pone.
    await expect(clase(page).getByRole('button', { name: /^Marcar a / })).toHaveCount(0);
    if (info.project.name === 'computadora') await expect(page.locator('[data-vista="dia"]')).toBeVisible();
    else await expect(page.locator('[data-vista="dia"]')).toBeHidden();
    await revisarAccesibilidad(page);
  });

  test('los tres puntos de una clase que aún no empieza', async ({ page }, info) => {
    const c = datosClases().reservar.libre;
    await visit(page, enClases({ dia: c.dia, clase: c.id }));
    expect(await tresPuntos(page, info, c.etiqueta)).toEqual(['Cambiar de coach', 'Mover la clase', 'Cancelar la clase']);
  });

  test('vacía, cancelada y sin poder leer', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.cerradoTarde.dia, clase: d.cerradoTarde.vacia.id }));
    await expect(clase(page).getByText('Nadie ha reservado esta clase.')).toBeVisible();
    await visit(page, enClases({ dia: d.cerradoTarde.dia, clase: d.cerradoTarde.cancelada.id }));
    await expect(clase(page).getByText('La canceló Ximena')).toBeVisible();
    await expect(clase(page).getByRole('button', { name: 'Más opciones de la clase' })).toHaveCount(0);
    await visit(page, `${enClases({ dia: d.lista.dia, clase: d.lista.id })}&fallar=clase`);
    await expect(clase(page).getByRole('alert')).toContainText('No pudimos cargar la lista');
  });

  test('corregir la lista de una clase que ya pasó', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Solo en computadora.');
    const d = datosClases();
    await visit(page, enClases({ dia: d.pasado.dia, clase: d.pasado.ocho.id }));
    await clase(page).getByRole('button', { name: 'Corregir la lista' }).click();
    const nora = clase(page).getByRole('listitem').filter({ hasText: corto(A.pasadoFalto) });
    await expect(nora.getByRole('radio', { name: 'Faltó' })).toBeChecked();
    // No cambia ninguna marca (regla 10 de los datos): B6 compara la semana pasada contra `pasado.semana`.
    await clase(page).getByRole('button', { name: 'Listo' }).click();
    await expect(clase(page).getByRole('radio')).toHaveCount(0);
  });

  test('«Reservar por una alumna» con «Llegó sin reserva» aún vacío: igual que antes (cambio aceptado 25)', async ({ page }) => {
    // Cuando Alumnas ponga `ENTRADAS_ALUMNAS.LlegoSinReserva`, este botón la abrirá en una clase de hoy sin terminar. Con
    // la entrada en `null`, nada cambia: la de hoy ya empezada no lo ofrece (la reserva cerró, `acceso.reservar`) y la de
    // otro día lo ofrece (B9 prueba la hoja que abre).
    const d = datosClases();
    await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
    await expect(clase(page).getByRole('heading', { level: 2 })).toHaveText(d.lista.etiqueta);
    await expect(clase(page).getByRole('button', { name: 'Reservar por una alumna' })).toHaveCount(0);
    await visit(page, enClases({ dia: d.reservar.dia, clase: d.reservar.libre.id }));
    await expect(clase(page).getByRole('button', { name: 'Reservar por una alumna' })).toBeVisible();
  });

  test('la salud de una clase de hace más de 2 días sí la ve (`salud.ver_todas`)', async ({ page }) => {
    const s = datosClases().pasado.saludPasada;
    await visit(page, enClases({ dia: s.dia, clase: s.clase }));
    await expect(clase(page).getByText(CLASES_E2E.saludPasada.lesion)).toBeVisible();
  });

  test('donde la clase toma el lugar del día, abre desde arriba y al cerrarla el día regresa a donde estaba', async ({ page }, info) => {
    const d = datosClases();
    if (info.project.name === 'computadora') await page.setViewportSize({ width: 1024, height: 400 });
    else await page.setViewportSize({ width: 390, height: 400 });
    const { libre } = d.reservar;
    await visit(page, enClases({ dia: libre.dia }));
    const y = () => page.evaluate(() => Math.round(window.scrollY));
    const abrir = async () => {
      const tarjeta = page.locator(`[data-vista="dia"] a[href*="clase=${libre.id}"]`);
      await page.evaluate(() => window.scrollTo(0, 120));
      const iba = await y();
      expect(iba).toBeGreaterThan(40);
      await tarjeta.evaluate((el: HTMLElement) => el.click()); // sin que Playwright mueva la página para alcanzarla
      await expect(clase(page)).toHaveAttribute('data-clase', libre.id);
      await expect.poll(y).toBe(0);
      return iba;
    };
    const iba = await abrir();
    await page.evaluate(() => window.scrollTo(0, 200));
    if (info.project.name === 'telefono') await page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' }).click();
    else await page.getByRole('navigation', { name: 'Dónde estás' }).getByRole('link', { name: 'Clases', exact: true }).click();
    await expect(clase(page)).toHaveCount(0);
    await expect.poll(y).toBe(iba);
    // Igual con el botón Atrás del navegador.
    const otra = await abrir();
    await page.goBack();
    await expect(clase(page)).toHaveCount(0);
    await expect.poll(y).toBe(otra);
  });

  for (const letra of ['normal', 'grande', 'mas-grande'] as const)
    test(`nada cortado, encimado ni tapado en la clase, con la letra «${letra}»`, async ({ page }, info) => {
      const d = datosClases();
      const anchos = info.project.name === 'telefono' ? [320, 390, 768] : [1024, 1280, 1440];
      for (const [ruta, corregir] of [
        [enClases({ dia: d.lista.dia, clase: d.lista.id }), false],
        [enClases({ dia: d.pasado.dia, clase: d.pasado.ocho.id }), true],
        [enClases({ dia: d.cerradoTarde.dia, clase: d.cerradoTarde.vacia.id }), false],
        [enClases({ dia: d.cerradoTarde.dia, clase: d.cerradoTarde.cancelada.id }), false],
      ] as const) {
        await visit(page, ruta);
        await page.evaluate((l) => document.documentElement.setAttribute('data-letra', l), letra);
        if (corregir) await clase(page).getByRole('button', { name: 'Corregir la lista' }).click();
        await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations === 1).map((a) => a.finished.catch(() => undefined))));
        for (const width of anchos) {
          await page.setViewportSize({ width, height: 900 });
          await nadaCortado(clase(page), 'a, button, p, h1, h2, li, header');
        }
      }
    });

  test('«Ver como» Recepción: la lista sin la salud (spec 3)', async ({ page }, info) => {
    // La cookie de «Ver como» es de cada pestaña de prueba; basta un tamaño (como reservas-2:tests/e2e/cuenta.spec.ts:95-110).
    test.skip(info.project.name !== 'computadora', 'Solo computadora.');
    const d = datosClases();
    const quien = CLASES_E2E.recepcion.nombre;
    await visit(page, '/panel/usuarios');
    await page.getByRole('link', { name: new RegExp(quien) }).click();
    await page.getByRole('button', { name: `Ver el panel como ${quien}` }).click();
    await expect(page).toHaveURL(/\/panel$/);
    const banner = page.getByRole('region', { name: 'Ver como' });
    try {
      await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
      await expect(clase(page).getByText(corto(A.conSalud), { exact: true })).toBeVisible();
      await expect(clase(page).getByText(CLASES_E2E.salud)).toHaveCount(0);
    } finally {
      await banner.getByRole('button', { name: 'Volver a mi panel' }).click();
      await expect(banner).toHaveCount(0);
    }
  });
});

test.describe('Coach de Clases', () => {
  test.use({ storageState: COACH_CLASES });

  test('la lista de una clase suya que empieza en más de 30 minutos no se marca aún (`listaAbreMinutos`)', async ({ page }) => {
    // `listaCerrada` (B2): una clase de Angelia a las 8:00 AM en un día lejano, con Tania.
    const d = datosClases();
    await visit(page, enClases({ dia: d.listaCerrada.dia, clase: d.listaCerrada.id }));
    await expect(clase(page).getByText(corto(A.listaCerrada), { exact: true })).toBeVisible();
    await expect(clase(page).getByRole('button', { name: /^Marcar a / })).toHaveCount(0);
  });

  test('no ve la salud de una clase suya de hace más de 2 días (`saludDiasAtras`)', async ({ page }) => {
    const s = datosClases().pasado.saludPasada;
    await visit(page, enClases({ dia: s.dia, clase: s.clase }));
    await expect(clase(page).getByText(corto(CLASES_E2E.saludPasada.alumna), { exact: true })).toBeVisible();
    await expect(clase(page).getByText(CLASES_E2E.saludPasada.lesion)).toHaveCount(0);
  });

  test('pasa lista y deja la nota; todo queda como estaba', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.');
    const d = datosClases();
    await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
    await expect(clase(page).getByText(CLASES_E2E.salud)).toBeVisible();
    await expect(clase(page).getByRole('button', { name: 'Más opciones de la clase' })).toHaveCount(0);
    const marca = clase(page).getByRole('button', { name: `Marcar a ${corto(A.sinMarcar)}: llegó` });
    await expect(marca).toHaveAttribute('aria-pressed', 'false');
    const lugares = () => clase(page).getByRole('listitem').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    const antes = await lugares();
    await marca.click();
    await expect(marca).toHaveAttribute('aria-pressed', 'true');
    expect(await lugares()).toEqual(antes); // al marcar no se mueve ningún renglón
    await expect(clase(page).getByText('2 de 4')).toBeVisible(); // Clara y ella: la cuenta de arriba va con la marca
    await page.reload();
    await expect(marca).toHaveAttribute('aria-pressed', 'true');
    await marca.click();
    await expect(marca).toHaveAttribute('aria-pressed', 'false');

    await clase(page).getByRole('button', { name: CLASES_E2E.nota }).click();
    await expect(clase(page).getByText('No escribas datos de salud aquí')).toBeVisible();
    const campo = clase(page).getByRole('textbox', { name: 'Nota para el equipo' });
    await campo.fill('x'.repeat(150));
    await expect(campo).toHaveValue('x'.repeat(140));
    await expect(clase(page).getByText('140 de 140')).toBeVisible();
    await campo.fill('💪'.repeat(140));
    await expect(clase(page).getByText('140 de 140')).toBeVisible(); // en letras, como el servidor (no 280)
    await campo.fill('Prueba de nota.');
    await clase(page).getByRole('button', { name: 'Guardar' }).click();
    await expect(clase(page).getByRole('button', { name: 'Prueba de nota.' })).toBeVisible();
    await clase(page).getByRole('button', { name: 'Prueba de nota.' }).click();
    await clase(page).getByRole('textbox', { name: 'Nota para el equipo' }).fill(CLASES_E2E.nota);
    await clase(page).getByRole('button', { name: 'Guardar' }).click();
    await expect(clase(page).getByRole('button', { name: CLASES_E2E.nota })).toBeVisible();
  });
});

test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });
  test('ve la lista sin marcar ni salud; la nota sí', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
    await expect(clase(page).getByText(corto(A.conSalud), { exact: true })).toBeVisible();
    await expect(clase(page).getByText(CLASES_E2E.salud)).toHaveCount(0);
    await expect(clase(page).getByRole('button', { name: /^Marcar a / })).toHaveCount(0);
    await expect(clase(page).getByRole('button', { name: CLASES_E2E.nota })).toBeVisible();
  });
});

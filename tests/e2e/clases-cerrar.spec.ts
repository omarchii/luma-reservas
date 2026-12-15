import { expect, test, type Page, type Request } from '@playwright/test';
import { DUENA, datosClases, enClases, revisarAccesibilidad, visit } from './helpers';

// Cerrar un día y volver a abrirlo (plan de Hoy y Clases, B12), en el día `cerrar`: 8:00 y 9:00 AM, 6:00 y 7:00 PM de Andrea
// (sin cuenta), con Juana en la de las 8:00. Solo lo usa este archivo, siempre es un día que no ha llegado y cada prueba que lo
// cierra lo vuelve a abrir. Lo que guarda va solo en `computadora` (corre antes que `telefono`, con la misma base): después, el
// día queda abierto pero sin Juana, porque al volver a abrir las clases regresan vacías. Lo que corre en los dos no la necesita.
test.use({ storageState: DUENA });

const vista = (page: Page) => page.locator('[data-vista="dia"]');

/** «Cerrar este día» va junto al título en computadora y al final del día en celular: el que se ve. */
async function abrirCerrar(page: Page) {
  const d = datosClases().cerrar;
  await visit(page, enClases({ dia: d.dia }));
  await vista(page).getByRole('button', { name: 'Cerrar este día' }).click();
  const h = page.getByRole('dialog', { name: `¿Cerrar el ${d.nombre}?` });
  await expect(h).toBeVisible();
  // Ya llegó el día: la forma de cargando (role=status) se fue.
  await expect(h.getByRole('status')).toHaveCount(0);
  return h;
}

/** Solo la acción que cierra: leer el día también es un POST. */
const esCerrar = (r: Request) => r.method() === 'POST' && (r.postData() ?? '').includes('"classIds"');

test('una sola pregunta: qué se cierra y qué pasa; al dejarlo abierto, el foco regresa a su botón', async ({ page }) => {
  const h = await abrirCerrar(page);
  await expect(h.getByRole('radio', { name: 'Todo el día' })).toBeChecked();
  await expect(h.getByText('clases se cancelan')).toBeVisible();
  await expect(h.locator('[data-dia-dibujado] [data-sale]')).toHaveCount(4);
  // La ✕ o el «No» lo decide la parte que se cierra, no el día entero (D-69; crítica 1, 2026-12-15): con alumnas a las
  // que les llega el aviso (las que piden «Qué les decimos»), su «No, dejarlo abierto» y sin ✕; sin ellas, la ✕ y sin el «No».
  const no = h.getByRole('button', { name: 'No, dejarlo abierto' });
  const equis = h.getByRole('button', { name: 'Cerrar', exact: true });
  // Juana se va del día cuando «con Juana y de verdad» cierra la mañana (solo en computadora): aquí puede estar o no.
  const conAlumnas = (await h.getByRole('textbox', { name: 'Qué les decimos' }).count()) > 0;
  await expect(conAlumnas ? equis : no).toHaveCount(0);
  await expect(conAlumnas ? no : equis).toBeVisible();
  await h.getByRole('radio', { name: 'La tarde' }).click();
  await expect(h.locator('[data-dia-dibujado] [data-sale]')).toHaveCount(2);
  await expect(h.getByText('alumnas con lugar')).toBeVisible();
  await expect(h.getByRole('textbox')).toHaveCount(0);
  await expect(h.getByRole('button', { name: 'Sí, cerrar la tarde' })).toBeEnabled();
  await revisarAccesibilidad(page);
  // La tarde no tiene a quién avisar: la ✕, aunque la mañana tenga alumnas.
  await expect(no).toHaveCount(0);
  await equis.click();
  await expect(h).toBeHidden();
  await expect(vista(page).getByRole('button', { name: 'Cerrar este día' })).toBeFocused();
});

test.describe('con Juana y de verdad', () => {
  test.describe.configure({ mode: 'serial' });
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora (el celular, con setViewportSize).'));

  for (const ancho of ['computadora', 'celular'] as const) {
    test(`con alguien con lugar, la recupera y se le puede escribir (${ancho})`, async ({ page }) => {
      if (ancho === 'celular') await page.setViewportSize({ width: 390, height: 844 });
      const h = await abrirCerrar(page);
      await expect(h.getByText('alumna recupera su clase')).toBeVisible();
      await h.getByRole('textbox', { name: 'Qué les decimos' }).fill('Mantenimiento.');
      await expect(h.getByText('14 de 140')).toBeVisible();
      // Al regresar a una parte con alumnas, lo escrito sigue ahí.
      await h.getByRole('radio', { name: 'La tarde' }).click();
      await expect(h.getByRole('textbox')).toHaveCount(0);
      await h.getByRole('radio', { name: 'La mañana' }).click();
      await expect(h.getByRole('textbox', { name: 'Qué les decimos' })).toHaveValue('Mantenimiento.');
      await revisarAccesibilidad(page);
      await h.getByRole('button', { name: 'No, dejarlo abierto' }).click();
      await expect(h).toBeHidden();
    });
  }

  test('sin internet: el error va solo; lo elegido y lo escrito se quedan', async ({ page, context }) => {
    const h = await abrirCerrar(page);
    await h.getByRole('radio', { name: 'La mañana' }).click();
    await h.getByRole('textbox', { name: 'Qué les decimos' }).fill('Mantenimiento.');
    await context.setOffline(true);
    try {
      await h.getByRole('button', { name: 'Sí, cerrar la mañana' }).click();
      await expect(h.getByRole('alert')).toHaveText('No se pudo cerrar. Revisa tu internet y vuelve a intentar.');
      await expect(h.getByRole('button', { name: 'Sí, cerrar la mañana' })).toBeFocused();
    } finally {
      await context.setOffline(false);
    }
    await expect(h.getByRole('radio', { name: 'La mañana' })).toBeChecked();
    await expect(h.getByRole('textbox', { name: 'Qué les decimos' })).toHaveValue('Mantenimiento.');
    await h.getByRole('button', { name: 'No, dejarlo abierto' }).click();
    await expect(h).toBeHidden();
  });

  test('mientras guarda no se toca dos veces; si la cierran, el resultado sale en un aviso', async ({ page }) => {
    const d = datosClases().cerrar;
    const h = await abrirCerrar(page);
    // Lo que se manda se detiene aquí y nunca llega al servidor: el día sigue abierto.
    let envios = 0;
    let soltar = () => {};
    const detenido = new Promise<void>((listo) => {
      soltar = listo;
    });
    await page.route('**/panel/clases**', async (route) => {
      if (!esCerrar(route.request())) return route.fallback();
      envios += 1;
      await detenido;
      await route.abort();
    });
    await h.getByRole('button', { name: 'Sí, cerrar el día' }).dblclick();
    await expect(h.getByRole('button', { name: 'Cerrando…' })).toBeVisible();
    await expect(h.getByRole('button', { name: 'No, dejarlo abierto' })).toBeDisabled();
    // Con Juana, sin ✕: trae «No, dejarlo abierto», que mientras guarda se apaga (D-66 y D-69; crítica 1, 2026-12-15). Se sale
    // con Esc.
    await expect(h.getByRole('button', { name: 'Cerrar', exact: true })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(h).toBeHidden();
    soltar();
    await expect(page.getByText(`No se pudo cerrar el ${d.nombre}. Revisa tu internet y vuelve a intentar.`)).toBeVisible();
    expect(envios).toBe(1);
  });

  test('cerrar la mañana avisa a Juana; volver a abrirla la deja vacía', async ({ page }) => {
    const d = datosClases().cerrar;
    const h = await abrirCerrar(page);
    await h.getByRole('radio', { name: 'La mañana' }).click();
    await h.getByRole('textbox', { name: 'Qué les decimos' }).fill('Mantenimiento del estudio. Una disculpa.');
    await h.getByRole('button', { name: 'Sí, cerrar la mañana' }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText(`Listo. La mañana del ${d.nombre} quedó cerrada y le avisamos a una alumna.`)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Deshacer' })).toHaveCount(0);
    await expect(vista(page).getByText('La mañana está cerrada.')).toBeVisible();
    await expect(page.locator('a[aria-current="date"]').filter({ visible: true })).toBeFocused();

    // Lo que queda del día es la tarde: sin pista, porque no hay qué elegir.
    await vista(page).getByRole('button', { name: 'Cerrar este día' }).click();
    const resto = page.getByRole('dialog', { name: `¿Cerrar el ${d.nombre}?` });
    await expect(resto.locator('[data-dia-dibujado] [data-hora]')).toHaveCount(2);
    await expect(resto.getByRole('radio')).toHaveCount(0);
    // La tarde ya no tiene alumnas: con ✕ y sin «No, dejarlo abierto» (D-69; crítica 1, 2026-12-15).
    await expect(resto.getByRole('button', { name: 'No, dejarlo abierto' })).toHaveCount(0);
    await resto.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(resto).toBeHidden();

    await vista(page).getByRole('button', { name: 'Volver a abrir la mañana' }).click();
    const r = page.getByRole('dialog', { name: `¿Volver a abrir la mañana del ${d.nombre}?` });
    await expect(r.getByText('Vuelven vacías: las reservas no regresan.')).toBeVisible();
    // Las horas que regresan, con la pieza de cerrar (bloque 8, reabrir8), y con ✕: sin «No, dejarla cerrada» (D-69; crítica 1, 2026-12-15).
    await expect(r.locator('[data-dia-dibujado] [data-hora]')).toHaveCount(2);
    await expect(r.locator('[data-dia-dibujado] [data-sale]')).toHaveCount(0);
    await expect(r.getByRole('button', { name: 'Cerrar', exact: true })).toHaveCount(1);
    await expect(r.getByRole('button', { name: 'No, dejarla cerrada' })).toHaveCount(0);
    await revisarAccesibilidad(page);
    await r.getByRole('button', { name: 'Sí, volver a abrir la mañana' }).click();
    await expect(r).toBeHidden();
    await expect(page.getByText(`Listo. La mañana del ${d.nombre} vuelve a estar abierta.`)).toBeVisible();
    await expect(vista(page).getByText('La mañana está cerrada.')).toHaveCount(0);
    await expect(vista(page).getByRole('img', { name: 'Clase de las 8:00 AM: 0 de 5 lugares ocupados' })).toBeVisible();
  });

  test('se cortó la respuesta pero sí se cerró: al repetir dice «Listo», no un error; y se vuelve a abrir', async ({ page }) => {
    const d = datosClases().cerrar;
    const h = await abrirCerrar(page);
    await h.getByRole('radio', { name: 'La tarde' }).click();
    let cortadas = 0;
    await page.route('**/panel/clases**', async (route) => {
      if (!esCerrar(route.request()) || cortadas > 0) return route.fallback();
      cortadas += 1;
      await route.fetch(); // llega al servidor y la respuesta se pierde
      await route.abort();
    });
    await h.getByRole('button', { name: 'Sí, cerrar la tarde' }).click();
    await expect(h.getByRole('alert')).toHaveText('No se pudo cerrar. Revisa tu internet y vuelve a intentar.');
    // Hasta saber si se guardó, la parte no cambia.
    await expect(h.getByRole('radiogroup')).toHaveAttribute('aria-disabled', 'true');
    await h.getByRole('button', { name: 'Sí, cerrar la tarde' }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText(`Listo. La tarde del ${d.nombre} quedó cerrada.`)).toBeVisible();
    await vista(page).getByRole('button', { name: 'Volver a abrir la tarde' }).click();
    await page.getByRole('button', { name: 'Sí, volver a abrir la tarde' }).click();
    await expect(page.getByText(`Listo. La tarde del ${d.nombre} vuelve a estar abierta.`)).toBeVisible();
    await expect(vista(page).getByText('La tarde está cerrada.')).toHaveCount(0);
  });

  test('cerrar todo el día y volver a abrirlo (ya sin alumnas: sin mensaje)', async ({ page }) => {
    const d = datosClases().cerrar;
    const h = await abrirCerrar(page);
    await expect(h.getByText('alumnas con lugar')).toBeVisible();
    await expect(h.getByRole('textbox')).toHaveCount(0);
    await h.getByRole('button', { name: 'Sí, cerrar el día' }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText(`Listo. El ${d.nombre} quedó cerrado.`)).toBeVisible();
    await vista(page).getByRole('button', { name: 'Volver a abrir el día' }).click();
    const r = page.getByRole('dialog', { name: `¿Volver a abrir el ${d.nombre}?` });
    await r.getByRole('button', { name: 'Sí, volver a abrir el día' }).click();
    await expect(r).toBeHidden();
    await expect(page.getByText(`Listo. El ${d.nombre} vuelve a estar abierto.`)).toBeVisible();
    await expect(vista(page).getByRole('button', { name: 'Cerrar este día' })).toBeVisible();
  });
});

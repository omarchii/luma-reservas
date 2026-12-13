import { expect, test, type Page } from '@playwright/test';
import { DUENA, datosClases, enClases, revisarAccesibilidad, visit } from './helpers';

// Cancelar una clase (plan de Hoy y Clases, B10): la de las 8:00 AM del día `cambios`, con Hilda e Iris. La última prueba la
// cancela de verdad y los proyectos comparten la base (`computadora` va antes de `telefono`): todo corre solo en
// `computadora`, y el celular se ve aquí mismo con `setViewportSize`.
test.use({ storageState: DUENA });
test.beforeEach(({}, info) => test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora (el celular, con setViewportSize).'));

const CELULAR = { width: 390, height: 844 };
const hoja = (page: Page) => page.getByRole('dialog', { name: '¿Cancelar esta clase?' });

/** «Cancelar la clase» en los tres puntos: en computadora, el menú chico; en celular, la hoja «La clase de las …» (B5). */
async function tocarCancelar(page: Page) {
  await page.getByRole('button', { name: 'Más opciones de la clase' }).click();
  await page
    .getByRole('menuitem', { name: 'Cancelar la clase' })
    .or(page.getByRole('dialog', { name: /^La clase de las? / }).getByRole('button', { name: 'Cancelar la clase' }))
    .click();
  await expect(hoja(page)).toBeVisible();
  return hoja(page);
}

async function abrirCancelar(page: Page, c = datosClases().cambios.cancelar) {
  await visit(page, enClases({ dia: c.dia, clase: c.id }));
  return tocarCancelar(page);
}

for (const ancho of ['computadora', 'celular'] as const) {
  test(`cuántas se quedan sin clase, el aviso y el mensaje; al volver a abrir, sin lo escrito (${ancho})`, async ({ page }) => {
    if (ancho === 'celular') await page.setViewportSize(CELULAR);
    const h = await abrirCancelar(page);
    await expect(h.locator('[data-boleto]')).toContainText('8:00 AM');
    await expect(h.locator('[data-boleto]')).toContainText('· 2 de 5');
    await expect(h.getByText('alumnas se quedan sin esta clase')).toBeVisible();
    await expect(h.getByText('reservas se les regresan')).toBeVisible();
    await expect(h.getByText('Les avisamos en su app y por correo.')).toBeVisible();
    const campo = h.getByRole('textbox', { name: 'Qué les decimos' });
    await expect(campo).toHaveCount(0);
    await h.getByRole('button', { name: 'Escribirles un mensaje' }).click();
    await expect(campo).toBeFocused();
    await expect(h.getByRole('button', { name: 'Escribirles un mensaje' })).toHaveCount(0);
    await campo.fill('Una disculpa.');
    await expect(h.getByText('13 de 140')).toBeVisible();
    await campo.fill('a'.repeat(150));
    await expect(campo).toHaveValue('a'.repeat(140));
    await revisarAccesibilidad(page);
    await h.getByRole('button', { name: 'No, dejarla' }).click();
    await expect(h).toBeHidden();
    // Sin volver a cargar: la hoja nace de nuevo en cada apertura (`key={vez}` de `HojasDeClasesProvider`, B2).
    await tocarCancelar(page);
    await expect(h.getByRole('button', { name: 'Escribirles un mensaje' })).toBeVisible();
    await expect(campo).toHaveCount(0);
    await h.getByRole('button', { name: 'No, dejarla' }).click();
    await expect(h).toBeHidden();
  });
}

test('sin alumnas no hay a quién avisar ni escribirle', async ({ page }) => {
  // La de las 7:00 PM de ese día está vacía (solo se mira).
  const h = await abrirCancelar(page, datosClases().cambios.coach);
  await expect(h.locator('[data-boleto]')).toContainText('· 0 de 5');
  await expect(h.getByRole('button', { name: 'Sí, cancelar la clase' })).toBeEnabled();
  await expect(h.getByText(/avisamos|se quedan? sin|se les? regresan?/)).toHaveCount(0);
  await expect(h.getByRole('button', { name: /^Escribir/ })).toHaveCount(0);
  await h.getByRole('button', { name: 'No, dejarla' }).click();
  await expect(h).toBeHidden();
});

test('sin internet: el error va solo y el mensaje se queda', async ({ page, context }) => {
  const h = await abrirCancelar(page);
  await h.getByRole('button', { name: 'Escribirles un mensaje' }).click();
  await h.getByRole('textbox', { name: 'Qué les decimos' }).fill('Una disculpa.');
  await context.setOffline(true);
  try {
    await h.getByRole('button', { name: 'Sí, cancelar la clase' }).click();
    await expect(h.getByRole('alert')).toHaveText('No se pudo cancelar. Revisa tu internet y vuelve a intentar.');
  } finally {
    await context.setOffline(false);
  }
  await expect(h.getByText('Les avisamos en su app y por correo.')).toHaveCount(0);
  await expect(h.getByRole('textbox', { name: 'Qué les decimos' })).toHaveValue('Una disculpa.');
  await expect(h.getByRole('button', { name: 'Sí, cancelar la clase' })).toBeEnabled();
  await h.getByRole('button', { name: 'No, dejarla' }).click();
  await expect(h).toBeHidden();
});

test('mientras guarda no se toca dos veces; si la cierran, el resultado sale en un aviso', async ({ page }) => {
  const h = await abrirCancelar(page);
  // Lo que se manda se detiene aquí y nunca llega al servidor: la clase sigue en pie.
  let envios = 0;
  let soltar = () => {};
  const detenido = new Promise<void>((listo) => {
    soltar = listo;
  });
  await page.route('**/panel/clases**', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    envios += 1;
    await detenido;
    await route.abort();
  });
  await h.getByRole('button', { name: 'Sí, cancelar la clase' }).dblclick();
  await expect(h.getByRole('button', { name: 'Cancelando…' })).toBeVisible();
  await expect(h.getByRole('button', { name: 'No, dejarla' })).toBeDisabled();
  // Mientras guarda no hay ✕ ni salida (D-66). Se cierra con Esc.
  await expect(h.getByRole('button', { name: 'Cerrar' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(h).toBeHidden();
  soltar();
  await expect(page.getByText('No se pudo cancelar la clase de las 8:00 AM. Revisa tu internet y vuelve a intentar.')).toBeVisible();
  expect(envios).toBe(1);
});

test('se cancela, se avisa y la clase lo dice', async ({ page }) => {
  const h = await abrirCancelar(page);
  await h.getByRole('button', { name: 'Sí, cancelar la clase' }).click();
  await expect(h).toBeHidden();
  await expect(page.getByText('Listo. Se canceló la clase de las 8:00 AM y les avisamos a las 2 alumnas.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Deshacer' })).toHaveCount(0);
  await expect(page.locator('[data-vista="clase"]').getByText(/^La canceló /)).toBeVisible();
});

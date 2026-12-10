import { expect, test, type Locator, type Page } from '@playwright/test';
import { COACH, DUENA, revisarAccesibilidad, visit } from './helpers';

const RUTA = '/panel/ajustes/horario';
const esPc = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;
const NO_SE_GUARDO = 'No se pudo guardar. Revisa tu internet y vuelve a intentar.';

/** Abre la hoja de un turno (`data-turno="<día>-<turno>"`, 0 = lunes); en celular, primero su día. */
async function abrirTurno(page: Page, weekday: number, turno: 'manana' | 'tarde') {
  if (!esPc(page)) await page.locator(`[data-dia="${weekday}"]`).click();
  await page.locator(`[data-turno="${weekday}-${turno}"]:visible`).click();
  const hoja = page.getByRole('dialog');
  await expect(hoja).toBeVisible();
  return hoja;
}

/** La pista «Desde cuándo»: elige la fecha `i` (0 a 2) y devuelve su texto en minúsculas («lun 4»). */
async function desde(hoja: Locator, i: number) {
  const opcion = hoja.getByRole('radiogroup', { name: 'Desde cuándo' }).getByRole('radio').nth(i);
  await opcion.click();
  await expect(opcion).toHaveAttribute('aria-checked', 'true');
  return (await opcion.innerText()).trim().toLowerCase();
}

const lasHoras = (hoja: Locator) => hoja.getByRole('group', { name: 'A qué horas' });

test.describe('el horario de siempre · Gerencia', () => {
  test.use({ storageState: DUENA });

  test('por turnos, con la coach y las horas de cada día', async ({ page }) => {
    await visit(page, RUTA);
    await expect(page.getByRole('heading', { level: 1, name: 'El horario de siempre' })).toBeVisible();
    if (esPc(page)) {
      for (const d of ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']) await expect(page.getByRole('heading', { level: 3, name: d })).toBeVisible();
    } else {
      await expect(page.getByRole('group', { name: 'Días de la semana' }).getByRole('button')).toHaveCount(6);
      await page.locator('[data-dia="5"]').click();
      await expect(page.locator('[data-dia="5"]')).toHaveAttribute('aria-pressed', 'true');
    }
    // El sábado en la tarde no tiene clases; el lunes en la tarde, de 6 a 8 PM.
    await expect(page.locator('[data-turno="5-tarde"]:visible')).toContainText('Agregar');
    if (!esPc(page)) await page.locator('[data-dia="0"]').click();
    await expect(page.locator('[data-turno="0-tarde"]:visible')).toContainText(esPc(page) ? '6, 7 y 8 PM' : '6:00, 7:00 y 8:00 PM');
    await expect(page.getByRole('button', { name: /^Las alumnas ven \d+ días?$/ })).toBeVisible();
    await expect(page.getByText(/^También es el horario que sale en /)).toBeVisible();
    await revisarAccesibilidad(page);
  });

  test('la hoja de un turno: quién, a qué horas y desde cuándo; Escape la cierra', async ({ page }) => {
    await visit(page, RUTA);
    const hoja = await abrirTurno(page, 0, 'tarde');
    await expect(hoja.getByRole('heading', { name: 'Lunes en la tarde' })).toBeVisible();
    await expect(hoja.getByRole('radiogroup', { name: '¿Quién da la clase?' })).toBeVisible();
    await expect(hoja.getByRole('radiogroup', { name: 'Desde cuándo' }).getByRole('radio')).toHaveCount(3);
    await expect(hoja.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
    // Prender una hora que no tiene: el botón dice desde cuándo guarda.
    const hora = (await lasHoras(hoja).locator('button[aria-pressed="false"]').first().innerText()).trim();
    const libre = lasHoras(hoja).getByRole('button', { name: hora, exact: true });
    await libre.click();
    await expect(libre).toHaveAttribute('aria-pressed', 'true');
    await expect(hoja.getByRole('button', { name: /^Guardar desde el / })).toBeEnabled();
    // Las flechas mueven la coach elegida (radiogroup).
    const coaches = hoja.getByRole('radiogroup', { name: '¿Quién da la clase?' });
    await coaches.locator('[aria-checked="true"]').focus();
    await page.keyboard.press('ArrowRight');
    await expect(coaches.locator('[aria-checked="true"]')).toBeFocused();
    await revisarAccesibilidad(page);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('un turno sin clases: primero la coach', async ({ page }) => {
    await visit(page, RUTA);
    const hoja = await abrirTurno(page, 5, 'tarde');
    await expect(hoja.getByText('Hoy no hay clases en este turno.')).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Elige quién da la clase' })).toBeDisabled();
    await hoja.getByRole('radiogroup', { name: '¿Quién da la clase?' }).getByRole('radio').first().click();
    await expect(hoja.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
    await lasHoras(hoja).getByRole('button').first().click();
    await expect(hoja.getByRole('button', { name: /^Guardar desde el / })).toBeEnabled();
    await hoja.getByRole('button', { name: 'No, dejarlo así' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('guardar desde la tercera fecha y dejarlo como estaba', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Guarda: una sola vez por corrida');
    await visit(page, RUTA);
    let hoja = await abrirTurno(page, 0, 'tarde');
    const fecha = await desde(hoja, 2);
    const libre = lasHoras(hoja).locator('button[aria-pressed="false"]').first();
    const hora = (await libre.innerText()).trim();
    await libre.click();
    await hoja.getByRole('button', { name: `Guardar desde el ${fecha}` }).click();
    await expect(page.getByText(new RegExp(`^Listo\\. Desde el ${fecha}, .+ da el lunes en la tarde\\.$`))).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('[data-turno="0-tarde"]:visible')).toContainText(`Cambia el ${fecha}`);
    // Como estaba: en esa fecha la hoja trae lo guardado; se apaga la hora y se guarda otra vez.
    hoja = await abrirTurno(page, 0, 'tarde');
    await desde(hoja, 2);
    const suya = lasHoras(hoja).getByRole('button', { name: hora, exact: true });
    await expect(suya).toHaveAttribute('aria-pressed', 'true');
    await suya.click();
    await hoja.getByRole('button', { name: `Guardar desde el ${fecha}` }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('[data-turno="0-tarde"]:visible')).not.toContainText('Cambia el');
  });

  test('si alguien cambió el turno mientras: «Alguien cambió esto mientras lo veías.» con lo nuevo a la vista', async ({ page, browser }, info) => {
    test.skip(info.project.name !== 'computadora', 'Guarda: una sola vez por corrida');
    await visit(page, RUTA);
    const hoja = await abrirTurno(page, 0, 'tarde');
    await desde(hoja, 2);
    // Otra persona, en otra ventana, guarda primero desde la misma fecha.
    const otra = await browser.newContext({ storageState: DUENA });
    const p2 = await otra.newPage();
    await visit(p2, RUTA);
    const hoja2 = await abrirTurno(p2, 0, 'tarde');
    const fecha = await desde(hoja2, 2);
    const suya = lasHoras(hoja2).locator('button[aria-pressed="false"]').first();
    const hora = (await suya.innerText()).trim();
    await suya.click();
    await hoja2.getByRole('button', { name: `Guardar desde el ${fecha}` }).click();
    await expect(p2.getByRole('dialog')).toHaveCount(0);
    // Aquí, otro cambio sobre lo que se leyó antes: no se guarda y la hoja trae lo de ahora.
    await lasHoras(hoja).locator('button[aria-pressed="true"]').first().click();
    await hoja.getByRole('button', { name: /^(Guardar|Quitar este turno) desde el / }).click();
    await expect(hoja.getByRole('alert')).toHaveText('Alguien cambió esto mientras lo veías.');
    await expect(lasHoras(hoja).getByRole('button', { name: hora, exact: true })).toHaveAttribute('aria-pressed', 'true');
    // Como estaba: se apaga la hora de la otra persona y se guarda con la marca nueva.
    await lasHoras(hoja).getByRole('button', { name: hora, exact: true }).click();
    await hoja.getByRole('button', { name: `Guardar desde el ${fecha}` }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('[data-turno="0-tarde"]:visible')).not.toContainText('Cambia el');
    await otra.close();
  });

  test('sin internet: el error va solo y lo elegido se queda', async ({ page, context }) => {
    await visit(page, RUTA);
    const hoja = await abrirTurno(page, 0, 'tarde');
    const libre = lasHoras(hoja).locator('button[aria-pressed="false"]').first();
    const hora = (await libre.innerText()).trim();
    await libre.click();
    await context.setOffline(true);
    await hoja.getByRole('button', { name: /^Guardar desde el / }).click();
    await expect(hoja.getByRole('alert')).toHaveText(NO_SE_GUARDO);
    await expect(lasHoras(hoja).getByRole('button', { name: hora, exact: true })).toHaveAttribute('aria-pressed', 'true');
    await context.setOffline(false);
    await hoja.getByRole('button', { name: 'No, dejarlo así' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('cuántos días ven las alumnas: el número y hasta cuándo, sin guardar', async ({ page }) => {
    await visit(page, RUTA);
    await page.getByRole('button', { name: 'Las alumnas ven 7 días' }).click();
    const hoja = page.getByRole('dialog', { name: '¿Cuántos días ven las alumnas?' });
    await expect(hoja.getByText('7 días', { exact: true })).toBeVisible();
    await expect(hoja.getByText('Como está hoy')).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Cambia el número primero' })).toBeDisabled();
    await hoja.getByRole('button', { name: 'Más' }).click();
    await expect(hoja.getByText('8 días', { exact: true })).toBeVisible();
    await expect(hoja.getByText('Hoy: 7 días')).toBeVisible();
    await expect(hoja.getByText(/^Con 8 días, reservan hasta el /)).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Dejarlo en 8 días' })).toBeEnabled();
    await hoja.getByRole('button', { name: 'Menos' }).click();
    await hoja.getByRole('button', { name: 'Menos' }).click();
    await expect(hoja.getByText('Los días que ya ven se quedan abiertos.')).toBeVisible();
    await revisarAccesibilidad(page);
    await hoja.getByRole('button', { name: 'No, dejarlo así' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});

test.describe('el horario de siempre · sin permiso', () => {
  test.use({ storageState: COACH });
  test('la coach no entra: «sin acceso»', async ({ page }) => {
    await visit(page, RUTA);
    await expect(page.getByRole('heading', { name: 'Esta parte no está en tu cuenta' })).toBeVisible();
  });
});

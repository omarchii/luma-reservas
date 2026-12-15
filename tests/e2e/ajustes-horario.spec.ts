import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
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

/** Detiene lo que la página le pide al servidor (las acciones van por POST) hasta dejarlo seguir o perderlo. */
async function detener(page: Page) {
  let parando = false;
  let detenidas: Route[] = [];
  await page.route(`**${RUTA}`, async (r) => {
    if (parando && r.request().method() === 'POST') detenidas.push(r);
    else await r.continue();
  });
  const acabar = async (como: (r: Route) => Promise<void>) => {
    await expect.poll(() => detenidas.length).toBeGreaterThan(0);
    parando = false;
    for (const r of detenidas) await como(r);
    detenidas = [];
  };
  return {
    desdeAqui: async () => {
      parando = true;
    },
    seguir: () => acabar((r) => r.continue()),
    /** Contesta lo del servidor, cambiado. */
    contestar: (cambiar: (texto: string) => string) =>
      acabar(async (r) => {
        const response = await r.fetch();
        await r.fulfill({ response, body: cambiar(await response.text()) });
      }),
    perder: () => acabar((r) => r.abort()),
  };
}

/** Baja la manija de la hoja `dy` px y la suelta (como en arrastre.spec.ts). Solo hay manija en el celular. */
async function arrastrar(page: Page, hoja: Locator, dy: number) {
  await expect(hoja).toHaveCSS('translate', 'none');
  const caja = (await hoja.locator('div[aria-hidden].cursor-grab').first().boundingBox())!;
  const x = caja.x + caja.width / 2;
  const y = caja.y + caja.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + dy, { steps: 5 });
  await expect(hoja).toHaveCSS('translate', `0px ${dy}px`);
  await page.mouse.up();
}

/** El primer renglón de la hoja (la primera coach del turno) y una hora en él, por su hora: «6:00, Cami», «6:00, libre»… */
const lasHoras = (hoja: Locator) => hoja.getByRole('group', { name: /^Las horas de / }).first();
const laHora = (grupo: Locator, hora: string) => grupo.getByRole('button', { name: new RegExp(`^${hora}, `) });

test.describe('el horario de siempre · Gerencia', () => {
  test.use({ storageState: DUENA });

  test('por turnos, con la coach y las horas de cada día', async ({ page }) => {
    await visit(page, RUTA);
    await expect(page.getByRole('heading', { level: 1, name: 'El horario de siempre' })).toBeVisible();
    if (esPc(page)) {
      for (const d of ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']) await expect(page.getByRole('heading', { level: 3, name: d })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Abrir los domingos' })).toBeVisible();
    } else {
      await expect(page.getByRole('group', { name: 'Días de la semana' }).getByRole('button')).toHaveCount(7);
      await page.locator('[data-dia="6"]').click();
      await expect(page.getByRole('button', { name: 'Abrir los domingos' })).toBeVisible();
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
    await expect(hoja.getByRole('heading', { name: 'Quién y a qué horas' })).toBeVisible();
    await expect(hoja.getByRole('radiogroup', { name: 'Desde cuándo' }).getByRole('radio')).toHaveCount(3);
    await expect(hoja.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
    // Prender una hora que no tiene: el botón dice desde cuándo guarda.
    const hora = (await lasHoras(hoja).locator('button[aria-pressed="false"]').first().innerText()).trim();
    const libre = laHora(lasHoras(hoja), hora);
    await libre.click();
    await expect(libre).toHaveAttribute('aria-pressed', 'true');
    await expect(hoja.getByRole('button', { name: /^Guardar desde el / })).toBeEnabled();
    // «Agregar a …» suma el renglón de otra coach (F3·2).
    const otra = hoja.getByRole('button', { name: /^Agregar a / }).first();
    const nombre = ((await otra.getAttribute('aria-label')) ?? '').replace(/^Agregar a /, '');
    await otra.click();
    await expect(hoja.getByRole('group', { name: `Las horas de ${nombre}` })).toBeVisible();
    await revisarAccesibilidad(page);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('un turno sin clases: se agrega una coach y sus horas', async ({ page }) => {
    await visit(page, RUTA);
    const hoja = await abrirTurno(page, 5, 'tarde');
    await expect(hoja.getByText(/^Hoy/)).toHaveCount(0);
    await expect(hoja.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
    await hoja.getByRole('button', { name: /^Agregar a / }).first().click();
    await expect(hoja.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
    await lasHoras(hoja).getByRole('button').first().click();
    await expect(hoja.getByRole('button', { name: /^Guardar desde el / })).toBeEnabled();
    // Sin «No, dejarlo así»: la ✕ arriba es la salida (D-69; crítica 1, 2026-12-15).
    await expect(hoja.getByRole('button', { name: 'No, dejarlo así' })).toHaveCount(0);
    await hoja.getByRole('button', { name: 'Cerrar', exact: true }).click();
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
    await expect(page.getByText(/^Listo\. El lunes en la tarde cambia desde el .+\.$/)).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('[data-turno="0-tarde"]:visible')).toContainText(`Cambia el ${fecha}`);
    // Como estaba: en esa fecha la hoja trae lo guardado; se apaga la hora y se guarda otra vez.
    hoja = await abrirTurno(page, 0, 'tarde');
    await desde(hoja, 2);
    const suya = laHora(lasHoras(hoja), hora);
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
    await expect(laHora(lasHoras(hoja), hora)).toHaveAttribute('aria-pressed', 'true');
    // Como estaba: se apaga la hora de la otra persona y se guarda con la marca nueva.
    await laHora(lasHoras(hoja), hora).click();
    await hoja.getByRole('button', { name: `Guardar desde el ${fecha}` }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('[data-turno="0-tarde"]:visible')).not.toContainText('Cambia el');
    await otra.close();
  });

  test('si la otra persona guardó desde una fecha posterior, un segundo toque no borra su cambio', async ({ page, browser }, info) => {
    test.skip(info.project.name !== 'computadora', 'Guarda: una sola vez por corrida');
    await visit(page, RUTA);
    const hoja = await abrirTurno(page, 0, 'tarde');
    await desde(hoja, 1);
    // Otra persona guarda desde la tercera fecha; aquí se elige la segunda.
    const otra = await browser.newContext({ storageState: DUENA });
    const p2 = await otra.newPage();
    await visit(p2, RUTA);
    const hoja2 = await abrirTurno(p2, 0, 'tarde');
    const fecha = await desde(hoja2, 2);
    const hora = (await lasHoras(hoja2).locator('button[aria-pressed="false"]').first().innerText()).trim();
    await laHora(lasHoras(hoja2), hora).click();
    await hoja2.getByRole('button', { name: `Guardar desde el ${fecha}` }).click();
    await expect(p2.getByRole('dialog')).toHaveCount(0);
    await otra.close();
    const deLaHoja = laHora(lasHoras(hoja), hora);
    await deLaHoja.click();
    await hoja.getByRole('button', { name: /^Guardar desde el / }).click();
    await expect(hoja.getByRole('alert')).toHaveText('Alguien cambió esto mientras lo veías.');
    // Sin tocar nada no se puede guardar: quitaría el cambio de la otra persona sin decirlo.
    await expect(hoja.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
    // Al tocar algo, el error se va y la hoja dice qué se quitaría.
    await deLaHoja.click();
    await expect(hoja.getByRole('alert')).toHaveCount(0);
    await expect(hoja.getByText(`También se quita el cambio que ya tenías para el ${fecha}.`)).toBeVisible();
    await expect(hoja.getByRole('button', { name: /^Guardar desde el / })).toBeEnabled();
    // Como estaba: en la tercera fecha se apaga la hora de la otra persona.
    await deLaHoja.click();
    await desde(hoja, 2);
    await expect(deLaHoja).toHaveAttribute('aria-pressed', 'true');
    await deLaHoja.click();
    await hoja.getByRole('button', { name: `Guardar desde el ${fecha}` }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('[data-turno="0-tarde"]:visible')).not.toContainText('Cambia el');
  });

  test('mientras guarda, la hoja no se cierra (Escape, la ✕, el velo ni arrastrarla)', async ({ page }, info) => {
    await visit(page, RUTA);
    const soltar = await detener(page);
    const sigueAbierta = async (hoja: Locator) => {
      await expect(hoja.getByRole('button', { name: 'Guardando…' })).toBeVisible();
      await page.keyboard.press('Escape');
      // Mientras guarda no hay ✕ ni salida (D-66).
      await expect(hoja.getByRole('button', { name: 'Cerrar' })).toHaveCount(0);
      await page.mouse.click(5, 5);
      await page.waitForTimeout(700); // lo que tarda en bajar una hoja que sí se cierra
      await expect(hoja).toBeVisible();
      if (info.project.name === 'telefono') {
        // Al bajarla de la manija regresa a su lugar.
        await arrastrar(page, hoja, 200);
        await expect(hoja).toHaveCSS('translate', 'none');
        await expect(hoja).toBeInViewport();
      }
      // La respuesta no llega (no se guarda nada): el error se ve en la misma hoja y ya se puede cerrar.
      await soltar.perder();
      await expect(hoja.getByRole('alert')).toHaveText(NO_SE_GUARDO);
      await expect(hoja.getByRole('alert')).toBeInViewport();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    };
    const hoja = await abrirTurno(page, 0, 'tarde');
    await lasHoras(hoja).locator('button[aria-pressed="false"]').first().click();
    await expect(hoja.getByRole('button', { name: /^Guardar desde el / })).toBeEnabled();
    await soltar.desdeAqui();
    await hoja.getByRole('button', { name: /^Guardar desde el / }).click();
    await sigueAbierta(hoja);
    await page.getByRole('button', { name: 'Las alumnas ven 7 días' }).click();
    const dias = page.getByRole('dialog');
    await dias.getByRole('button', { name: 'Más' }).click();
    await soltar.desdeAqui();
    await dias.getByRole('button', { name: 'Dejarlo en 8 días' }).click();
    await sigueAbierta(dias);
  });

  test('no se guarda antes de saber qué se queda como está: el botón espera la vista previa', async ({ page }) => {
    await visit(page, RUTA);
    const soltar = await detener(page);
    const hoja = await abrirTurno(page, 0, 'tarde');
    await soltar.desdeAqui();
    await lasHoras(hoja).locator('button[aria-pressed="false"]').first().click();
    const guardar = hoja.getByRole('button', { name: /^Guardar desde el / });
    await expect(guardar).toBeVisible();
    await expect(guardar).toBeDisabled();
    await soltar.seguir();
    await expect(guardar).toBeEnabled();
    // Si la vista previa falla sin decir por qué, se deja guardar: lo que impide, lo dice el servidor al guardar.
    await soltar.desdeAqui();
    await lasHoras(hoja).locator('button[aria-pressed="false"]').first().click();
    await expect(guardar).toBeDisabled();
    await soltar.perder();
    await expect(guardar).toBeEnabled();
    // Y si no contesta (se fue el internet a media pregunta), a los 5 s también: el botón no se queda apagado.
    await soltar.desdeAqui();
    await lasHoras(hoja).locator('button[aria-pressed="true"]').first().click();
    await expect(guardar).toBeDisabled();
    await expect(guardar).toBeEnabled({ timeout: 10_000 });
    // Si contesta después, la hoja sí dice qué se queda igual (aquí, una clase puesta en la respuesta).
    // La lista se cambia entera, venga vacía o no: los lunes, lo armado acaba en lunes y sus clases de las 23:31 y 23:35 (Inés e Irene, con alumnas) ya vienen.
    await soltar.contestar((t) => t.replace(/"seQuedan":\[[^\]]*\]/, '"seQuedan":[{"classId":"x","fecha":"2027-01-04","time":"18:00"}]'));
    await expect(hoja.getByText(/^La del lun 4.* a las 6:00 PM ya tiene alumnas: se queda igual\. Cámbiala desde Clases\.$/)).toBeVisible();
    await expect(guardar).toBeEnabled();
  });

  test('sin internet: el error va solo y lo elegido se queda', async ({ page, context }) => {
    await visit(page, RUTA);
    const hoja = await abrirTurno(page, 0, 'tarde');
    const libre = lasHoras(hoja).locator('button[aria-pressed="false"]').first();
    const hora = (await libre.innerText()).trim();
    await libre.click();
    // Ya contestó la vista previa: lo que se queda sin internet es guardar.
    await expect(hoja.getByRole('button', { name: /^Guardar desde el / })).toBeEnabled();
    await context.setOffline(true);
    await hoja.getByRole('button', { name: /^Guardar desde el / }).click();
    await expect(hoja.getByRole('alert')).toHaveText(NO_SE_GUARDO);
    await expect(laHora(lasHoras(hoja), hora)).toHaveAttribute('aria-pressed', 'true');
    await context.setOffline(false);
    // Sin «No, dejarlo así»: la ✕ arriba es la salida (D-69; crítica 1, 2026-12-15).
    await expect(hoja.getByRole('button', { name: 'No, dejarlo así' })).toHaveCount(0);
    await hoja.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('cuántos días ven las alumnas: el número y hasta cuándo, sin guardar', async ({ page }, info) => {
    await visit(page, RUTA);
    await page.getByRole('button', { name: 'Las alumnas ven 7 días' }).click();
    const hoja = page.getByRole('dialog', { name: '¿Cuántos días ven las alumnas?' });
    await expect(hoja.getByText('7 días', { exact: true })).toBeVisible();
    // El gris bajo el número, solo desde 600: en celular, un renglón de apoyo como máximo (bloque 10, ELECCIONES-P10).
    const gris = info.project.name === 'telefono' ? 'toBeHidden' : 'toBeVisible';
    await expect(hoja.getByText('Como está hoy'))[gris]();
    await expect(hoja.getByRole('button', { name: 'Cambia el número primero' })).toBeDisabled();
    await hoja.getByRole('button', { name: 'Más' }).click();
    await expect(hoja.getByText('8 días', { exact: true })).toBeVisible();
    await expect(hoja.getByText('Hoy: 7 días'))[gris]();
    await expect(hoja.getByText(/^Con 8 días, reservan hasta el /)).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Dejarlo en 8 días' })).toBeEnabled();
    await hoja.getByRole('button', { name: 'Menos' }).click();
    await hoja.getByRole('button', { name: 'Menos' }).click();
    await expect(hoja.getByText('Los días que ya ven se quedan abiertos.')).toBeVisible();
    await revisarAccesibilidad(page);
    // Sin «No, dejarlo así»: la ✕ arriba es la salida (D-69; crítica 1, 2026-12-15).
    await expect(hoja.getByRole('button', { name: 'No, dejarlo así' })).toHaveCount(0);
    await hoja.getByRole('button', { name: 'Cerrar', exact: true }).click();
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

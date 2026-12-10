import { expect, test, type Page } from '@playwright/test';
import { CLASES_E2E, DUENA, datosClases, enClases, revisarAccesibilidad, visit } from './helpers';

// «Agregar una clase» (plan de Hoy y Clases, B7). Solo Gerencia (`clases.abrir`); que Recepción y la coach no vean la
// entrada lo prueba el día (B3). Lo que guarda va solo en computadora y se deja como estaba («Deshacer»).
test.use({ storageState: DUENA });

const hoja = (page: Page) => page.getByRole('dialog', { name: 'Agregar una clase' });

async function abrirDesdeElDia(page: Page, dia: string) {
  await visit(page, enClases({ dia }));
  await page.locator('[data-vista="dia"]').getByRole('button', { name: 'Agregar una clase' }).first().click();
  await expect(hoja(page)).toBeVisible();
  // Ya llegó el cuadro: la forma de cargando (role=status) se fue.
  await expect(hoja(page).getByRole('status')).toHaveCount(0);
  return hoja(page);
}

test('abre con la hora de siempre libre y la coach del turno; el texto justo en cada ancho', async ({ page }, info) => {
  const d = datosClases();
  const h = await abrirDesdeElDia(page, d.agregar.dia);
  await expect(h.getByRole('radio', { name: `${d.agregar.etiqueta}, de siempre` })).toBeChecked();
  await expect(h.getByRole('radio', { name: 'Andrea, da la tarde' })).toBeChecked();
  await expect(h.locator('[data-boleto]')).toContainText(d.agregar.etiqueta);
  await expect(h.getByText('Es solo esta vez; el horario fijo va en Ajustes.')).toBeVisible();
  if (info.project.name === 'computadora') {
    await expect(h.getByText('Una clase extra, a la hora que elijas')).toBeVisible();
    await expect(h.getByRole('button', { name: 'Agregar la clase con Andrea' })).toBeEnabled();
  } else {
    await expect(h.getByText('Una clase extra, a la hora que elijas')).toBeHidden();
    await expect(h.getByRole('button', { name: 'Agregar clase', exact: true })).toBeEnabled();
    await expect(h.getByRole('heading', { name: 'Quién la da · Andrea' })).toBeVisible();
  }
  await revisarAccesibilidad(page);
  await h.getByRole('button', { name: 'Mejor no' }).click();
  await expect(h).toBeHidden();
});

test('«Otra hora»: las demás, las tachadas y su renglón; la coach sigue al turno', async ({ page }) => {
  const d = datosClases();
  const h = await abrirDesdeElDia(page, d.agregar.dia);
  await h.getByRole('button', { name: 'Otra hora' }).click();
  await expect(h.getByRole('button', { name: 'Otra hora' })).toHaveAttribute('aria-expanded', 'true');
  await expect(h.getByRole('radio', { name: '8:00 AM, ya hay clase' })).toBeDisabled();
  await expect(h.getByText('Las tachadas ya tienen clase.')).toBeVisible();
  await h.getByRole('radio', { name: '7:00 AM', exact: true }).click();
  await expect(h.getByRole('radio', { name: '7:00 AM', exact: true })).toBeChecked();
  await expect(h.getByRole('radio', { name: /, da la mañana$/ })).toBeChecked();
  await revisarAccesibilidad(page);
  await h.getByRole('button', { name: 'Mejor no' }).click();
});

test('un día sin horas de siempre libres: las demás ya abiertas y «Elige la hora» apagado', async ({ page }) => {
  const h = await abrirDesdeElDia(page, datosClases().sinAbrir.dia);
  await expect(h.getByRole('button', { name: 'Otra hora' })).toHaveCount(0);
  await expect(h.getByText('Las horas de siempre ya tienen clase este día. Las tachadas ya tienen clase.')).toBeVisible();
  await expect(h.getByRole('button', { name: 'Elige la hora' })).toBeDisabled();
  await expect(h.locator('[data-boleto]')).toContainText('Elige la hora');
  await h.getByRole('button', { name: 'Mejor no' }).click();
});

test('sin internet: la hoja lo dice y lo elegido se queda', async ({ page, context }) => {
  const d = datosClases();
  const h = await abrirDesdeElDia(page, d.agregar.dia);
  await h.getByRole('radio', { name: new RegExp(`^${CLASES_E2E.coachNueva}, `) }).click();
  await context.setOffline(true);
  try {
    await h.getByRole('button', { name: /^Agregar (clase|la clase con )/ }).click();
    await expect(h.getByRole('alert')).toHaveText('No se pudo agregar la clase. Revisa tu internet y vuelve a intentar.');
  } finally {
    await context.setOffline(false);
  }
  await expect(h.getByRole('radio', { name: `${d.agregar.etiqueta}, de siempre` })).toBeChecked();
  await expect(h.getByRole('radio', { name: new RegExp(`^${CLASES_E2E.coachNueva}, `) })).toBeChecked();
  await expect(h.getByText('Es solo esta vez; el horario fijo va en Ajustes.')).toHaveCount(0);
  await expect(h.getByRole('button', { name: /^Agregar (clase|la clase con )/ })).toBeEnabled();
  await h.getByRole('button', { name: 'Mejor no' }).click();
});

test('agregarla y deshacerla', async ({ page }, info) => {
  test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.');
  const d = datosClases();
  const h = await abrirDesdeElDia(page, d.agregar.dia);
  await h.getByRole('button', { name: 'Agregar la clase con Andrea' }).click();
  await expect(h).toBeHidden();
  await expect(page.getByText(`Listo. Ya hay clase el ${d.agregar.nombre} a las ${d.agregar.etiqueta} con Andrea.`)).toBeVisible();
  // «Deshacer» dura 7 s: primero se deshace y luego se mira que la hora volvió a quedar libre.
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
  const otra = await abrirDesdeElDia(page, d.agregar.dia);
  await expect(otra.getByRole('radio', { name: `${d.agregar.etiqueta}, de siempre` })).toBeChecked();
  await otra.getByRole('button', { name: 'Mejor no' }).click();
});

test('mientras está agregada, su hora sale tachada', async ({ page }, info) => {
  test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.');
  const d = datosClases();
  await (await abrirDesdeElDia(page, d.agregar.dia)).getByRole('button', { name: 'Agregar la clase con Andrea' }).click();
  const deshacer = page.getByRole('button', { name: 'Deshacer' });
  await expect(deshacer).toBeVisible();
  // El aviso sigue 7 s: sin volver a cargar la página (se perdería), se abre otra vez y se deshace en cuanto se vio la
  // hora tachada (el día ya no tiene horas de siempre libres). La hoja nace de nuevo en cada apertura (`key={vez}` de B2)
  // y lee el cuadro otra vez: no debe salir un momento la hora libre y elegida de la vez anterior.
  await page.locator('[data-vista="dia"]').getByRole('button', { name: 'Agregar una clase' }).first().click();
  const h = hoja(page);
  await expect(h.getByRole('radio', { name: `${d.agregar.etiqueta}, ya hay clase` })).toBeDisabled();
  // Con la lectura vieja, la hora tachada seguiría elegida y «Agregar la clase con Andrea» encendido.
  await expect(h.getByRole('button', { name: 'Elige la hora' })).toBeDisabled();
  await h.getByRole('button', { name: 'Mejor no' }).click();
  await deshacer.click();
  await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
});

test('si alguien la agrega mientras tanto: el error va solo y esa hora queda tachada', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.');
  const d = datosClases();
  const h = await abrirDesdeElDia(page, d.agregar.dia);
  // Otra persona (la misma cuenta en otra pestaña) agrega una clase a esa hora primero, con OTRA coach: si fuera Andrea
  // también, el servidor revisa antes la coach (`abrirClase`, `clase-extra.ts`) y la primera pestaña recibiría «Andrea ya da otra
  // clase a esa hora.», no el error del salón. Yuridia (`CLASES_E2E.coachNueva`): sin cuenta, no le llega ningún aviso.
  const otra = await context.newPage();
  const h2 = await abrirDesdeElDia(otra, d.agregar.dia);
  await h2.getByRole('radio', { name: new RegExp(`^${CLASES_E2E.coachNueva}, `) }).click();
  await h2.getByRole('button', { name: `Agregar la clase con ${CLASES_E2E.coachNueva}` }).click();
  await expect(otra.getByRole('button', { name: 'Deshacer' })).toBeVisible();
  await h.getByRole('button', { name: 'Agregar la clase con Andrea' }).click();
  await expect(h.getByRole('alert')).toHaveText(`Alguien acaba de agregar una clase a las ${d.agregar.etiqueta}. Elige otra hora.`);
  await expect(h.getByText('Es solo esta vez; el horario fijo va en Ajustes.')).toHaveCount(0);
  await expect(h.getByRole('radio', { name: `${d.agregar.etiqueta}, ya hay clase` })).toBeDisabled();
  await expect(h.getByRole('button', { name: 'Elige la hora' })).toBeDisabled();
  // Se deja como estaba: la otra pestaña deshace la suya (7 s de margen).
  await otra.getByRole('button', { name: 'Deshacer' }).click();
  await expect(otra.getByText('Listo, quedó como estaba.')).toBeVisible();
  await otra.close();
});

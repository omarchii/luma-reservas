import { expect, test, type Page } from '@playwright/test';
import { DUENA, RECEPCION, datosAlumnas, visit } from './helpers';

const ficha = (page: Page) => page.locator('[data-vista="ficha"]');
const abrir = async (page: Page, id: string) => {
  await visit(page, `/panel/alumnas?alumna=${id}`);
  await ficha(page).getByRole('button', { name: 'Ajustar', exact: true }).click();
  const hoja = page.getByRole('dialog');
  await expect(hoja.getByRole('heading', { name: /^Ajustar lo de / })).toBeVisible();
  return hoja;
};
const diaAntes = (fecha: string) => {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });
  // Dos de estas gastan estado: no se repiten; la segunda vuelta ya no encontraría a Ana Lucía como la dejaron los datos y
  // el fallo de verdad quedaría tapado.
  test.describe.configure({ retries: 0 });

  test('bajar a 0, guardar y deshacer', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.');
    const d = datosAlumnas().ajustar;
    const hoja = await abrir(page, d.studentId);
    // Sin el renglón bajo el título del dibujo (D-54) y sin ✕ abajo: «No, dejarlo así» es su salida.
    await expect(hoja.getByText('Cambia sus clases o dale más días.')).toHaveCount(0);
    await expect(hoja.getByText('clases · sin cambio')).toBeVisible();
    await expect(hoja.getByText('vence · sin cambio')).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
    const menos = hoja.getByRole('button', { name: 'Quitarle una clase' });
    for (let i = 0; i < d.quedan; i++) await menos.click();
    await expect(menos).toBeDisabled();
    await expect(hoja.getByText(`clases · tenía ${d.quedan}`)).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Elige el motivo' })).toBeDisabled();
    await hoja.getByRole('radio', { name: 'Corrección' }).click();
    await hoja.getByRole('button', { name: /^Dejarle 0 clases, hasta el / }).click();
    await expect(hoja).toBeHidden();
    await expect(page.getByText(/^Listo\. .+ tiene 0 clases, hasta el .+\.$/)).toBeVisible();
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
    // Quedó como estaba: vuelve a abrir con lo de antes.
    const otra = await abrir(page, d.studentId);
    await expect(otra.getByRole('button', { name: 'Quitarle una clase' })).toBeEnabled();
  });

  test('subir una y darle 7 días', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.');
    const d = datosAlumnas().ajustar;
    const hoja = await abrir(page, d.studentId);
    await hoja.getByRole('button', { name: 'Darle una clase más' }).click();
    await hoja.getByRole('radio', { name: '+7' }).click();
    await expect(hoja.getByRole('radio', { name: '+7' })).toBeChecked();
    await expect(hoja.getByText(/^vence · era el /)).toBeVisible();
    await hoja.getByRole('radio', { name: 'Cortesía' }).click();
    await hoja.getByRole('button', { name: new RegExp(`^Dejarle ${d.quedan + 1} clases, hasta el `) }).click();
    await expect(page.getByText(new RegExp(`^Listo\\. ${d.nombre} tiene ${d.quedan + 1} clases, hasta el .+\\.$`))).toBeVisible();
  });

  test('la fecha antes de una clase reservada: el error va solo, ligado a la fecha, y no pierde lo elegido', async ({ page }) => {
    const errores: Error[] = [];
    page.on('pageerror', (e) => errores.push(e));
    const d = datosAlumnas().ajustar;
    const hoja = await abrir(page, d.studentId);
    // La fecha grande abre el calendario del sistema (o le da el foco al campo): tocarla no rompe nada. El calendario no se
    // maneja desde Playwright: se cierra con Escape y la fecha se escribe en su campo.
    await hoja.getByRole('button', { name: /^Vence el .+\. Elegir otra fecha$/ }).click();
    await page.keyboard.press('Escape');
    await expect(hoja).toBeVisible();
    await hoja.getByLabel('Cuándo vence').fill(diaAntes(d.claseReservada));
    await expect(hoja.getByText(/^vence · era el /)).toBeVisible();
    await hoja.getByRole('radio', { name: 'Corrección' }).click();
    await hoja.getByRole('button', { name: /^Dejarle \d+ clases?, hasta el / }).click();
    const alerta = hoja.getByRole('alert');
    await expect(alerta).toHaveText(/^Tiene una clase el .+ con ese paquete: no puede vencer antes\.$/);
    await expect(hoja.getByRole('radio', { name: 'Corrección' })).toBeChecked();
    await expect(hoja.getByLabel('Cuándo vence')).toHaveAttribute('aria-invalid', 'true');
    const idError = await alerta.getAttribute('id');
    expect(idError).toBeTruthy();
    await expect(hoja.getByRole('button', { name: /^Vence el / })).toHaveAttribute('aria-describedby', idError!);
    // Tocar otro control borra el error.
    await hoja.getByRole('radio', { name: '+3' }).click();
    await expect(alerta).toHaveCount(0);
    expect(errores).toEqual([]);
  });

  test('la red caída: el error del dibujo y lo elegido se queda', async ({ page }) => {
    const d = datosAlumnas().ajustar;
    const hoja = await abrir(page, d.studentId);
    await hoja.getByRole('button', { name: 'Darle una clase más' }).click();
    await hoja.getByRole('radio', { name: 'Otro' }).click();
    await page.context().setOffline(true);
    await hoja.getByRole('button', { name: /^Dejarle / }).click();
    await expect(hoja.getByRole('alert')).toHaveText('No se pudo guardar. Revisa tu internet y vuelve a intentar.');
    await page.context().setOffline(false);
    await expect(hoja.getByText(/^clases · tenía \d+$/)).toBeVisible();
    await expect(hoja.getByRole('radio', { name: 'Otro' })).toBeChecked();
    // Sale sin guardar con su negación.
    await hoja.getByRole('button', { name: 'No, dejarlo así' }).click();
    await expect(hoja).toBeHidden();
  });

  // Lo apartado de Alumnas, grupo F (dibujo aprobado el 2026-12-12). Solo miran: no guardan.
  test('el Ilimitado: «Ajustar» sale y la hoja trae solo la fecha', async ({ page }) => {
    const hoja = await abrir(page, datosAlumnas().ilimitado.studentId);
    await expect(hoja.getByRole('button', { name: 'Quitarle una clase' })).toHaveCount(0);
    await expect(hoja.getByText(/^clases · /)).toHaveCount(0);
    await expect(hoja.getByText('vence · sin cambio')).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
    await hoja.getByRole('radio', { name: '+7' }).click();
    await expect(hoja.getByText(/^vence · era el /)).toBeVisible();
    await hoja.getByRole('radio', { name: 'Salud o viaje' }).click();
    await expect(hoja.getByRole('button', { name: /^Dejarlo hasta el \d+ [a-z]+$/ })).toBeEnabled();
    await hoja.getByRole('button', { name: 'No, dejarlo así' }).click();
    await expect(hoja).toBeHidden();
  });

  test('un paquete vencido: el botón apagado dice qué falta', async ({ page }) => {
    const hoja = await abrir(page, datosAlumnas().devolverVencido.studentId);
    await expect(hoja.getByText('venció · sin cambio')).toBeVisible();
    // La fecha llega, a lo más, a un año desde hoy (caso 6 de la revisión del dinero, 2026-12-12): el `max` del campo.
    // (El día lo da el servidor: con la hora fingida de `test:e2e:hora` el navegador no lo sabe; aquí, que va de 11 a 12 meses.)
    const campo = hoja.getByLabel('Cuándo vence');
    const [max, vence] = [await campo.getAttribute('max'), await campo.inputValue()];
    const meses = (Date.parse(`${max}T12:00:00Z`) - Date.parse(`${vence}T12:00:00Z`)) / (30.44 * 86_400_000);
    expect(meses, `max ${max}, vence ${vence}`).toBeGreaterThan(11);
    expect(meses, `max ${max}, vence ${vence}`).toBeLessThan(13.5);
    // Cuántas se le vencieron, del servidor (Mónica: 12 clases, 8 usadas; grupo F, decidido el 2026-12-12).
    await expect(hoja.getByText('clases · se le vencieron 4', { exact: true })).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
    await hoja.getByRole('radio', { name: '+7' }).click();
    await expect(hoja.getByText(/^vence · venció el /)).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Falta darle clases' })).toBeDisabled();
    await hoja.getByRole('button', { name: 'Darle una clase más' }).click();
    await hoja.getByRole('button', { name: 'Darle una clase más' }).click();
    await expect(hoja.getByText('clases · tenía 0')).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Elige el motivo' })).toBeDisabled();
    await hoja.getByRole('radio', { name: 'Cortesía' }).click();
    await expect(hoja.getByRole('button', { name: /^Dejarle 2 clases, hasta el / })).toBeEnabled();
    // Solo clases, sin días: le faltan días (se vuelve a abrir en blanco).
    const otra = await abrir(page, datosAlumnas().devolverVencido.studentId);
    await otra.getByRole('button', { name: 'Darle una clase más' }).click();
    await expect(otra.getByRole('button', { name: 'Falta darle días' })).toBeDisabled();
  });

  test('si el calendario no abre, el campo toma el lugar de la fecha grande', async ({ page }) => {
    const d = datosAlumnas().ajustar;
    await page.addInitScript(() => {
      HTMLInputElement.prototype.showPicker = () => {
        throw new DOMException('Sin calendario', 'NotAllowedError');
      };
    });
    const hoja = await abrir(page, d.studentId);
    await hoja.getByRole('button', { name: /^Vence el .+\. Elegir otra fecha$/ }).click();
    const campo = hoja.getByLabel('Cuándo vence');
    await expect(campo).toBeVisible();
    await expect(campo).toBeFocused();
    await expect(hoja.getByRole('button', { name: /^Vence el .+\. Elegir otra fecha$/ })).toHaveCount(0);
    await campo.fill(diaAntes(d.claseReservada));
    await expect(hoja.getByText(/^vence · era el /)).toBeVisible();
  });
});

test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });
  test('no ve «Ajustar»', async ({ page }) => {
    const d = datosAlumnas().ajustar;
    await visit(page, `/panel/alumnas?alumna=${d.studentId}`);
    await expect(ficha(page).getByText(d.nombre).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ajustar', exact: true })).toHaveCount(0);
  });
});

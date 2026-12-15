import { expect, test, type Locator, type Page } from '@playwright/test';
import { DUENA, datosAlumnas, visit } from './helpers';

/** La ficha con «Sus clases» abierta: empieza cerrada (tarea 7). */
const fichaConSusClases = async (page: Page, studentId: string) => {
  await visit(page, `/panel/alumnas?alumna=${studentId}`);
  const susClases = page.locator('[data-vista="ficha"]').getByRole('button', { name: /^Sus clases/ });
  await susClases.click();
  await expect(susClases).toHaveAttribute('aria-expanded', 'true');
};
/**
 * Su clase que se puede cambiar, por su botón y no por el id de los datos: cambiarla crea otra reserva (`move.ts`) y
 * «Deshacer», otra más, así que tras «cambiarla y deshacer» el `bookingId` de `datosAlumnas()` ya no existe, y el proyecto
 * `telefono` corre después de todo `computadora` (`workers: 1`). Por eso `cambiar` y `cambiarLlena` traen una sola clase que
 * se pueda cambiar.
 */
const suClase = (page: Page) => page.locator('[data-vista="ficha"] [data-booking]').filter({ has: page.getByRole('button', { name: 'Cambiarla' }) }).first();
const abrir = async (page: Page, studentId: string) => {
  await fichaConSusClases(page, studentId);
  await suClase(page).getByRole('button', { name: 'Cambiarla' }).click();
  const hoja = page.getByRole('dialog');
  // La lista llega con `diaAction`: la primera llamada compila `@/app/panel/clases/actions` en `next dev` y tarda más que los
  // 5 s de `expect` de esta máquina (en la CI, 15). Se espera a la lista, con su clase de ahora, con tiempo explícito.
  await expect(hoja.getByRole('button', { name: /Aquí está/ })).toBeVisible({ timeout: 15_000 });
  return hoja;
};
/** El aviso con «Deshacer» dura 7 s (`UNDO_MS`): con el foco en su botón se pausa (`pauseUndoToasts`) mientras se mira la ficha. */
const pausarDeshacer = async (page: Page) => {
  const deshacer = page.getByRole('button', { name: 'Deshacer' });
  await deshacer.focus();
  return deshacer;
};
const conHora = (hora: string) => new RegExp(hora.replace(/[.:]/g, '\\$&'));
/** La clase de esa hora y el primer lugar libre: los lugares son radios en un `fieldset` (A3), no botones. */
const pasarA = async (hoja: Locator, hora: string) => {
  await hoja.getByRole('button', { name: conHora(hora) }).first().click();
  await hoja.locator('label:has(input[type="radio"]:not([disabled]))').first().click();
  await hoja.getByRole('button', { name: /^Pasarla al lugar \d+$/ }).click();
};

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });
  // Dos de estas gastan estado: no se repiten; la segunda vuelta ya no encontraría la clase donde la dejaron los datos y el
  // fallo de verdad quedaría tapado.
  test.describe.configure({ retries: 0 });

  // Primero las que no guardan.
  test('abre con su título, «Es la misma clase de su paquete» y «Aquí está» en la suya', async ({ page }) => {
    const d = datosAlumnas().cambiar;
    const hoja = await abrir(page, d.studentId);
    await expect(hoja.getByRole('heading', { name: `Cambiar a ${d.nombre} de clase` })).toBeVisible();
    // A la vista aunque la lista sea larga: va con los botones, que se quedan fijos abajo (Fable, dif. 13).
    await expect(hoja.getByText('Es la misma clase de su paquete: no usa otra.')).toBeInViewport();
    await expect(hoja.getByRole('button', { name: /Aquí está/ })).toBeDisabled(); // ya a la vista (`abrir`)
    // Bajo su nombre, dónde está ahora (dif. 11).
    const suRenglon = hoja.locator('b', { hasText: new RegExp(`^${d.nombre} `) });
    await expect(suRenglon).toHaveCount(1);
    // Hoy, «Hoy a las 9:00 AM · lugar 1»; otro día, corta, «Sáb 2 ene, 6:00 PM · lugar 1» (lo apartado, I; 2026-12-12).
    await expect(hoja.getByText(new RegExp(`(Hoy a las? \\d{1,2}:\\d{2} [AP]M|\\S{3} \\d{1,2} [a-z]{3}, \\d{1,2}:\\d{2} [AP]M) · lugar ${d.lugar}$`))).toBeVisible();
    await hoja.getByRole('button', { name: conHora(d.otraHora) }).first().click();
    await expect(hoja.getByRole('heading', { name: '¿En qué lugar?' })).toBeVisible();
    // El paso del lugar: sin su renglón, y el boleto dice con quién es la clase (dif. 14).
    await expect(suRenglon).toHaveCount(0);
    await expect(hoja.getByText(/^Con \S/)).toBeVisible();
    await expect(hoja.getByText(`Le avisamos a ${d.nombre} en su app y por correo.`)).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Elige un lugar' })).toBeDisabled();
    // «Regresar» y la ✕ (D-69; crítica 1, 2026-12-15); «Regresar» vuelve a la clase sin guardar nada.
    await expect(hoja.getByRole('button', { name: 'Cerrar', exact: true })).toBeVisible();
    await hoja.getByRole('button', { name: 'Regresar' }).click();
    await expect(hoja.getByRole('heading', { name: `Cambiar a ${d.nombre} de clase` })).toBeVisible();
  });

  test('«No, dejarla donde está» cierra la hoja y deja su clase como estaba', async ({ page }) => {
    const d = datosAlumnas().cambiar;
    await fichaConSusClases(page, d.studentId);
    const antes = await suClase(page).getAttribute('data-booking');
    await suClase(page).getByRole('button', { name: 'Cambiarla' }).click();
    const hoja = page.getByRole('dialog');
    await hoja.getByRole('button', { name: 'No, dejarla donde está' }).click();
    await expect(hoja).toBeHidden();
    await expect(page.getByText(/^Listo\./)).toHaveCount(0);
    await expect(page.locator(`[data-booking="${antes}"]`).getByRole('button', { name: 'Cambiarla' })).toBeVisible();
  });

  test('a menos de 6 horas no se ofrece', async ({ page }) => {
    // Nadie cambia la de `cambiarPronto`: su id sigue sirviendo.
    const d = datosAlumnas().cambiarPronto;
    await fichaConSusClases(page, d.studentId);
    await expect(page.locator(`[data-booking="${d.bookingId}"]`)).toBeVisible();
    await expect(page.locator(`[data-booking="${d.bookingId}"]`).getByRole('button', { name: 'Cambiarla' })).toHaveCount(0);
  });

  test('cambiarla y deshacer: regresa a su clase y su lugar', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.');
    const d = datosAlumnas().cambiar;
    const hoja = await abrir(page, d.studentId);
    await pasarA(hoja, d.otraHora);
    await expect(hoja).toBeHidden();
    await expect(page.getByText(new RegExp(`^Listo\\. ${d.nombre} pasó a las? ${d.otraHora.replace(/[.:]/g, '\\$&')}, lugar \\d+\\.$`))).toBeVisible();
    const deshacer = await pausarDeshacer(page);
    // La ficha ya la enseña en la clase nueva.
    await expect(suClase(page)).toContainText(conHora(d.otraHora));
    await deshacer.click();
    // Dice a dónde volvió, ya sin «Deshacer» (I del dibujo de lo apartado, 2026-12-12).
    await expect(page.getByText(new RegExp(`^Listo\\. ${d.nombre} volvió a las? \\d{1,2}:\\d{2} [AP]M, lugar ${d.lugar}\\.$`))).toBeVisible();
    await expect(page.getByRole('button', { name: 'Deshacer' })).toHaveCount(0);
    await expect(suClase(page)).toContainText(`lugar ${d.lugar}`);
    await expect(suClase(page)).not.toContainText(conHora(d.otraHora));
  });

  test('su lugar de antes ya se ofreció: «Deshacer» no la regresa', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.');
    const d = datosAlumnas().cambiarLlena;
    const hoja = await abrir(page, d.studentId);
    await pasarA(hoja, d.otraHora);
    await expect(hoja).toBeHidden();
    await (await pausarDeshacer(page)).click();
    // Lo dice y dónde se queda, sin «Deshacer» (I del dibujo de lo apartado, 2026-12-12).
    await expect(page.getByText(new RegExp(`^Ya tomaron su lugar de las? \\d{1,2}:\\d{2} [AP]M\\. \\S+ se queda a las? ${d.otraHora.replace(/[.:]/g, '\\$&')}\\.$`))).toBeVisible();
    await expect(page.getByRole('button', { name: 'Deshacer' })).toHaveCount(0);
    await expect(suClase(page)).toContainText(conHora(d.otraHora));
  });
});

import { expect, test, type Page } from '@playwright/test';
import { DUENA, RECEPCION, datosAlumnas, visit } from './helpers';

/** La ficha con «Sus clases» abierta: empieza cerrada (tarea 7). */
const abrirFicha = async (page: Page, id: string) => {
  await visit(page, `/panel/alumnas?alumna=${id}`);
  const susClases = page.locator('[data-vista="ficha"]').getByRole('button', { name: /^Sus clases/ });
  await susClases.click();
  await expect(susClases).toHaveAttribute('aria-expanded', 'true');
};
const hoja = (page: Page) => page.getByRole('dialog');
const entrada = (page: Page, bookingId: string) => page.locator(`[data-booking="${bookingId}"]`).getByRole('button', { name: 'Devolver' });

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });
  // Dos de estas gastan estado: no se repiten, porque la segunda vuelta ya no encontraría la clase sin devolver y el fallo
  // de verdad quedaría tapado.
  test.describe.configure({ retries: 0 });

  test('devolver con su motivo y deshacer', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.');
    const d = datosAlumnas().devolver;
    await abrirFicha(page, d.studentId);
    await entrada(page, d.bookingId).click();
    await expect(hoja(page).getByRole('heading', { name: '¿Devolverle esta clase?' })).toBeVisible();
    await expect(hoja(page).getByText('Faltó a esta clase')).toBeVisible();
    await expect(hoja(page).getByText('le van a quedar')).toBeVisible();
    // Vigente: sin días.
    await expect(hoja(page).getByRole('radio', { name: '7 días' })).toHaveCount(0);
    const boton = hoja(page).getByRole('button', { name: 'Elige el motivo' });
    await expect(boton).toBeDisabled();
    await expect(hoja(page).getByRole('radiogroup', { name: '¿Por qué?' })).toBeVisible();
    await hoja(page).getByRole('radio', { name: 'Se enfermó' }).click();
    await hoja(page).getByRole('button', { name: 'Sí, devolvérsela' }).click();
    await expect(hoja(page)).toBeHidden();
    await expect(page.getByText(`Listo. A ${d.nombre} le quedan ${d.quedan + 1} clases.`)).toBeVisible();
    // La ficha ya la enseña devuelta: sin «Devolver».
    await expect(entrada(page, d.bookingId)).toHaveCount(0);
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
    await expect(entrada(page, d.bookingId)).toBeVisible();
  });

  test('con el paquete vencido elige los días', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.');
    // Su propia alumna: no se deshace, y `devolverVencido` lo miran Recepción y las capturas.
    const d = datosAlumnas().devolverVencidoGerencia;
    await abrirFicha(page, d.studentId);
    await entrada(page, d.bookingId).click();
    await expect(hoja(page).getByText(/^Su paquete venció el .+: dale días\.$/)).toBeVisible();
    await expect(hoja(page).getByText('le van a quedar')).toHaveCount(0);
    await expect(hoja(page).getByRole('radio', { name: '7 días' })).toBeChecked();
    await hoja(page).getByRole('radio', { name: '15 días' }).click();
    await hoja(page).getByRole('radio', { name: 'Error nuestro' }).click();
    await hoja(page).getByRole('button', { name: 'Devolvérsela, con 15 días' }).click();
    // D-T10 = A: «Listo» con «Deshacer», como con el paquete vigente.
    await expect(page.getByText(`Listo. A ${d.nombre} le queda 1 clase.`)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Deshacer' })).toBeVisible();
  });

  test('«No, dejarla así» cierra sin devolver', async ({ page }) => {
    const d = datosAlumnas().devolverVencido;
    await abrirFicha(page, d.studentId);
    await entrada(page, d.bookingId).click();
    await hoja(page).getByRole('radio', { name: 'Otro' }).click();
    await hoja(page).getByRole('button', { name: 'No, dejarla así' }).click();
    await expect(hoja(page)).toBeHidden();
    await expect(entrada(page, d.bookingId)).toBeVisible();
  });

  // Lo apartado de Alumnas, grupo E (dibujo aprobado el 2026-12-12). Solo miran: no gastan estado.
  test('la cancelada tarde dice «Canceló tarde esta clase» bajo la hora', async ({ page }) => {
    const d = datosAlumnas().devolverTarde;
    await abrirFicha(page, d.studentId);
    await entrada(page, d.bookingId).click();
    await expect(hoja(page).getByText('Canceló tarde esta clase')).toBeVisible();
    await expect(hoja(page).getByText('Faltó a esta clase')).toHaveCount(0);
    await hoja(page).getByRole('button', { name: 'No, dejarla así' }).click();
    await expect(hoja(page)).toBeHidden();
  });

  test('vencido de otro paquete: «Ese paquete ya venció: dale días.», sin números', async ({ page }) => {
    const d = datosAlumnas().devolverOtroPaquete;
    await abrirFicha(page, d.studentId);
    await entrada(page, d.bookingId).click();
    await expect(hoja(page).getByText('Ese paquete ya venció: dale días.', { exact: true })).toBeVisible();
    await expect(hoja(page).getByText('le van a quedar')).toHaveCount(0);
    await expect(hoja(page).getByRole('radio', { name: '7 días' })).toBeChecked();
    await hoja(page).getByRole('button', { name: 'No, dejarla así' }).click();
    await expect(hoja(page)).toBeHidden();
  });

  test('una clase ya devuelta no se ofrece', async ({ page }) => {
    const d = datosAlumnas().devuelta;
    await abrirFicha(page, d.studentId);
    await expect(page.locator(`[data-booking="${d.bookingId}"]`)).toBeVisible();
    await expect(entrada(page, d.bookingId)).toHaveCount(0);
  });
});

test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });

  test('con el paquete vencido: se lo pide a Gerencia, y solo la ✕', async ({ page }) => {
    const d = datosAlumnas().devolverVencido;
    await abrirFicha(page, d.studentId);
    await entrada(page, d.bookingId).click();
    await expect(hoja(page).getByRole('heading', { name: `El paquete de ${d.nombre} ya venció` })).toBeVisible();
    // Un renglón simple, como el dibujo de lo apartado (grupo E); ya no el candado «Esto lo ve Gerencia» del bloque 2.
    await expect(hoja(page).getByRole('heading', { name: 'Esto lo ve Gerencia' })).toHaveCount(0);
    await expect(hoja(page).getByText(/^Su paquete venció el .+\. Pídele a Gerencia que se la devuelva\.$/)).toBeVisible();
    await expect(hoja(page).getByRole('button', { name: /devolvérsela/i })).toHaveCount(0);
    await expect(hoja(page).getByRole('radio')).toHaveCount(0);
    // Solo avisa: la ✕ y ningún otro botón (D-67; decidido por el usuario).
    await expect(hoja(page).getByRole('button')).toHaveCount(1);
    await hoja(page).getByRole('button', { name: 'Cerrar' }).click();
    await expect(hoja(page)).toBeHidden();
  });

  test('vencido de otro paquete: sin la fecha, «Ese paquete ya venció. Pídele a Gerencia…» (grupo E)', async ({ page }) => {
    const d = datosAlumnas().devolverOtroPaquete;
    await abrirFicha(page, d.studentId);
    await entrada(page, d.bookingId).click();
    await expect(hoja(page).getByRole('heading', { name: `El paquete de ${d.nombre} ya venció` })).toBeVisible();
    await expect(hoja(page).getByText('Ese paquete ya venció. Pídele a Gerencia que se la devuelva.', { exact: true })).toBeVisible();
    await expect(hoja(page).getByRole('button')).toHaveCount(1);
  });
});

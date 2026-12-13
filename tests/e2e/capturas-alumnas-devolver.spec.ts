import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, ratonAfuera, sinReloj } from './capturas-comun';
import { DUENA, RECEPCION, datosAlumnas, visit } from './helpers';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_ALUMNAS, 'Solo con CAPTURAS=1 y CAPTURAS_ALUMNAS=1 (datos de Alumnas).');
test.setTimeout(240_000);
const SALIDA = 'fidelidad/alumnas';
const ALTO: Record<number, number> = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390] : info.project.name === 'computadora' ? [768, 1024, 1280, 1440] : []);
const letraGrande = async (p: Page) => p.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));

async function foto(
  page: Page,
  info: TestInfo,
  studentId: string,
  bookingId: string,
  nombre: string,
  antes?: (p: Page) => Promise<void>,
  anchos = anchosDe(info),
  letra = false,
) {
  for (const ancho of anchos) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, `/panel/alumnas?alumna=${studentId}`);
    if (letra) await letraGrande(page);
    await page.locator('[data-vista="ficha"]').getByRole('button', { name: /^Sus clases/ }).click(); // empieza cerrada
    await page.locator(`[data-booking="${bookingId}"]`).getByRole('button', { name: 'Devolver' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    if (antes) await antes(page);
    await sinReloj(page);
    await quieta(page);
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`);
  }
}

test.describe('devolver · Gerencia', () => {
  test.use({ storageState: DUENA });
  test('estados', async ({ page }, info) => {
    const d = datosAlumnas();
    await foto(page, info, d.devolver.studentId, d.devolver.bookingId, 'devolver-pregunta');
    await foto(page, info, d.devolver.studentId, d.devolver.bookingId, 'devolver-con-motivo', (p) => p.getByRole('dialog').getByRole('radio', { name: 'Se enfermó' }).click());
    // El error de la red (estado `error` del dibujo): sin red al tocar el botón, así que no se guarda nada.
    await foto(page, info, d.devolver.studentId, d.devolver.bookingId, 'devolver-error', async (p) => {
      const h = p.getByRole('dialog');
      await h.getByRole('radio', { name: 'Se enfermó' }).click();
      await p.context().setOffline(true);
      await h.getByRole('button', { name: 'Sí, devolvérsela' }).click();
      await expect(h.getByRole('alert')).toHaveText('No se pudo devolver. Revisa tu internet y vuelve a intentar.');
      await p.context().setOffline(false);
      await ratonAfuera(p); // el botón se quedaría con su color de «encima»
    });
    await foto(page, info, d.devolverVencido.studentId, d.devolverVencido.bookingId, 'devven-gerencia');
    // Lo apartado, grupo E (2026-12-12): la cancelada tarde y el vencido de otro paquete (sin fecha), también con error.
    await foto(page, info, d.devolverTarde.studentId, d.devolverTarde.bookingId, 'apartado-e-devolver-tarde', (p) => expect(p.getByRole('dialog').getByText('Canceló tarde esta clase')).toBeVisible());
    await foto(page, info, d.devolverOtroPaquete.studentId, d.devolverOtroPaquete.bookingId, 'apartado-e-devven-sin-fecha', (p) => expect(p.getByRole('dialog').getByText('Ese paquete ya venció: dale días.')).toBeVisible());
    await foto(page, info, d.devolverOtroPaquete.studentId, d.devolverOtroPaquete.bookingId, 'apartado-e-devven-sin-fecha-error', async (p) => {
      const h = p.getByRole('dialog');
      await h.getByRole('radio', { name: '15 días' }).click();
      await h.getByRole('radio', { name: 'Error nuestro' }).click();
      await p.context().setOffline(true);
      await h.getByRole('button', { name: 'Devolvérsela, con 15 días' }).click();
      await expect(h.getByRole('alert')).toHaveText('No se pudo devolver. Revisa tu internet y vuelve a intentar.');
      await p.context().setOffline(false);
      await expect(h.getByText(/dale días\.$/)).toHaveCount(0);
      await expect(h.getByRole('radio', { name: '15 días' })).toBeChecked();
      await ratonAfuera(p);
    });
    // Con el paquete vencido y el error de la red: el error toma el lugar del renglón del vencimiento (D-54); los días y el
    // motivo se quedan con lo elegido.
    await foto(page, info, d.devolverVencido.studentId, d.devolverVencido.bookingId, 'devven-error', async (p) => {
      const h = p.getByRole('dialog');
      await expect(h.getByText(/^Su paquete venció el .+: dale días\.$/)).toBeVisible();
      await h.getByRole('radio', { name: '15 días' }).click();
      await h.getByRole('radio', { name: 'Error nuestro' }).click();
      await p.context().setOffline(true);
      await h.getByRole('button', { name: 'Devolvérsela, con 15 días' }).click();
      await expect(h.getByRole('alert')).toHaveText('No se pudo devolver. Revisa tu internet y vuelve a intentar.');
      await p.context().setOffline(false);
      await expect(h.getByText(/dale días\.$/)).toHaveCount(0);
      await expect(h.getByRole('radio', { name: '15 días' })).toBeChecked();
      await ratonAfuera(p);
    });
  });

  test('con «Más grande»: 390 y 1024', async ({ page }, info) => {
    const d = datosAlumnas();
    const anchos = info.project.name === 'telefono' ? [390] : info.project.name === 'computadora' ? [1024] : [];
    const motivo = (p: Page) => p.getByRole('dialog').getByRole('radio', { name: 'Se enfermó' }).click();
    await foto(page, info, d.devolver.studentId, d.devolver.bookingId, 'devolver-con-motivo-grande', motivo, anchos, true);
    await foto(page, info, d.devolverVencido.studentId, d.devolverVencido.bookingId, 'devven-gerencia-grande', motivo, anchos, true);
    await foto(page, info, d.devolverTarde.studentId, d.devolverTarde.bookingId, 'apartado-e-devolver-tarde-grande', motivo, anchos, true);
    await foto(page, info, d.devolverOtroPaquete.studentId, d.devolverOtroPaquete.bookingId, 'apartado-e-devven-sin-fecha-grande', motivo, anchos, true);
  });
});

test.describe('devolver · Recepción', () => {
  test.use({ storageState: RECEPCION });
  // Con CAPTURAS, la cuenta de Recepción solo existe con los datos de Clases (preparar.setup.ts, SIN_CLASES).
  test.skip(!process.env.CAPTURAS_CLASES, 'Recepción pide además CAPTURAS_CLASES=1.');
  test('estados', async ({ page }, info) => {
    const d = datosAlumnas();
    await foto(page, info, d.devolverVencido.studentId, d.devolverVencido.bookingId, 'devven-recepcion');
    await foto(page, info, d.devolverOtroPaquete.studentId, d.devolverOtroPaquete.bookingId, 'apartado-e-devven-recepcion-sin-fecha');
  });
});

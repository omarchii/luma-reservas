import { rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { SAVED_FOR_PUBLISH } from '../../src/lib/messages';
import { LAST_PUBLISH_FAILED, PUBLISH_DONE } from '../../src/lib/publish/messages';
import { COACH, DUENA, HORIZONTAL, ensureGalleryDescribed, reload, uploadPhoto, visit } from './helpers';

// El servidor de pruebas lee este archivo (playwright.config): "falla" hace que la publicación termine mal.
// Sin archivo, todo sale bien. Cada prueba lo pone si lo necesita y se borra al terminar.
const SIM = path.resolve(__dirname, '../../.publicar-simulado-e2e');
const PUBLISH_BUTTON = /^Publicar \d+ cambios?$/;
const PHONE_CHANGE = 'Cambió el teléfono del estudio';
// La publicación del simulador dura 2 s; el panel pregunta cada 5 s cómo va.
const PUBLISHING = { timeout: 30_000 };

async function cambiarTelefono(page: Page, telefono: string) {
  await visit(page, '/panel/estudio');
  const contacto = page.getByRole('region', { name: 'Contacto' });
  await contacto.getByLabel('Teléfono').fill(telefono);
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText(SAVED_FOR_PUBLISH, { exact: true })).toBeVisible();
}
const telefonoNuevo = () => String(Date.now()).slice(-7).replace(/^(\d{3})(\d{4})$/, '+52 998 $1 $2');
const renglon = (scope: Page | Locator) => scope.getByRole('listitem').filter({ hasText: PHONE_CHANGE });

test.describe('publicar (dueña)', () => {
  test.use({ storageState: DUENA });
  // Por si una corrida anterior se cortó y dejó el archivo.
  test.beforeEach(() => rmSync(SIM, { force: true }));
  test.afterEach(() => rmSync(SIM, { force: true }));
  // No depende de que otra prueba haya descrito las fotos de la galería.
  test.beforeEach(async ({ page }) => ensureGalleryDescribed(page));

  test('revisa, regresa, deshace y publica', async ({ page }) => {
    const telefono = telefonoNuevo();
    await cambiarTelefono(page, telefono);
    await visit(page, '/panel/publicar');
    await expect(page.getByRole('heading', { level: 1, name: /^Vas a publicar/ })).toBeVisible();
    await expect(renglon(page)).toContainText(telefono);

    await renglon(page).getByRole('button', { name: 'Regresar a como está en la página' }).click();
    await expect(page.getByText('El teléfono quedó como está en tu página.')).toBeVisible();
    await expect(renglon(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Listo, quedó como lo tenías.')).toBeVisible();
    await expect(renglon(page)).toContainText(telefono);

    await expect(page.getByText('Antes de publicar:')).toHaveCount(0);
    await page.getByRole('button', { name: PUBLISH_BUTTON }).click();
    await expect(page.getByRole('heading', { name: 'Publicando tu página…' })).toBeVisible();
    await expect(page.getByRole('heading', { name: PUBLISH_DONE })).toBeVisible(PUBLISHING);
    await expect(page.getByRole('heading', { name: PUBLISH_DONE })).toBeFocused();

    const site = await (await page.request.get('/api/public/site')).json();
    expect(site.estudio.contacto.telefono).toBe(telefono);

    // Ya no queda nada: al volver a entrar, la página está al día.
    await reload(page);
    await expect(page.getByRole('heading', { name: 'Tu página está al día' })).toBeVisible();
  });

  test('si falla, los cambios siguen y se puede reintentar', async ({ page }) => {
    await cambiarTelefono(page, telefonoNuevo());
    writeFileSync(SIM, 'falla');
    await visit(page, '/panel/publicar');
    await page.getByRole('button', { name: PUBLISH_BUTTON }).click();
    const failed = page.getByRole('heading', { name: 'No se pudo publicar' });
    await expect(failed).toBeVisible(PUBLISHING);
    await expect(failed).toBeFocused();
    await expect(renglon(page)).toBeVisible();
    // Con la falla a la vista solo se ofrece Reintentar.
    await expect(page.getByRole('button', { name: PUBLISH_BUTTON })).toHaveCount(0);

    // Al volver a entrar, una nota dice que la última vez falló y se puede publicar otra vez.
    await reload(page);
    await expect(page.getByText(LAST_PUBLISH_FAILED)).toBeVisible();
    await expect(renglon(page)).toBeVisible();
    await page.getByRole('button', { name: PUBLISH_BUTTON }).click();
    await expect(page.getByRole('heading', { name: 'Publicando tu página…' })).toBeVisible();
    await expect(failed).toBeVisible(PUBLISHING);

    rmSync(SIM, { force: true });
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByRole('heading', { name: PUBLISH_DONE })).toBeVisible(PUBLISHING);
  });

  test('en computadora, arriba ya no hay Publicar; el panel lateral se abre desde el Inicio', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Solo computadora');
    await cambiarTelefono(page, telefonoNuevo());
    await visit(page, '/panel');
    await expect(page.getByRole('region', { name: 'Barra de arriba' }).getByRole('button', { name: /^Publicar/ })).toHaveCount(0);
    const abrir = page.getByRole('region', { name: 'Tu página tiene cambios esperando.' }).getByRole('button', { name: 'Revisar y publicar' });
    await abrir.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: /^Vas a publicar/ })).toBeVisible();
    await expect(renglon(dialog)).toBeVisible();
    await dialog.getByRole('button', { name: 'Cerrar' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(abrir).toBeFocused();
  });

  test('en computadora, Inicio abre el panel y "Volver al inicio" lo cierra', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Solo computadora');
    await cambiarTelefono(page, telefonoNuevo());
    await visit(page, '/panel');
    // La portada con foto dice cuántos cambios esperan; cuáles son se ve en el panel lateral.
    const card = page.getByRole('region', { name: 'Tu página tiene cambios esperando.' });
    await expect(card.getByText(/^\d+ cambios? sin publicar$/)).toBeVisible();
    await card.getByRole('button', { name: 'Revisar y publicar' }).click();
    const dialog = page.getByRole('dialog');
    await expect(renglon(dialog)).toBeVisible();
    await dialog.getByRole('button', { name: PUBLISH_BUTTON }).click();
    await expect(dialog.getByRole('heading', { name: PUBLISH_DONE })).toBeVisible(PUBLISHING);
    // Ya está en Inicio: el enlace no cambia de pantalla, pero el panel se cierra igual.
    await dialog.getByRole('link', { name: 'Volver al inicio' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/\/panel$/);
  });

  test('en el teléfono, a Publicar se llega por Ajustes', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Solo teléfono');
    await cambiarTelefono(page, telefonoNuevo());
    // Ni la barra flotante ni la cabecera lo llevan.
    await expect(page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: /^Publicar/ })).toHaveCount(0);
    await visit(page, '/panel');
    await expect(page.getByRole('banner').getByRole('link', { name: /^Publicar/ })).toHaveCount(0);
    await visit(page, '/panel/ajustes');
    const fila = page.getByRole('link', { name: /^Publicar, \d+ por publicar$/ });
    await expect(fila).toBeVisible();
    await fila.click();
    await expect(page).toHaveURL(/\/panel\/publicar$/);
    await expect(renglon(page)).toBeVisible();
  });
});

test.describe('Publicar · historial', () => {
  test.use({ storageState: DUENA });
  test.beforeEach(() => rmSync(SIM, { force: true }));
  test.beforeEach(async ({ page }) => ensureGalleryDescribed(page));

  test('después de publicar, el historial muestra la publicación nueva arriba', async ({ page }) => {
    await cambiarTelefono(page, telefonoNuevo());
    await visit(page, '/panel/publicar');
    await page.getByRole('button', { name: PUBLISH_BUTTON }).click();
    // Mientras se publica se ven los pasos. Igual de seguro que "Publicando tu página…" en la otra prueba: el
    // simulador tarda 2 s y el panel pregunta cada 5 s, así que los pasos siguen a la vista al menos hasta esa consulta.
    await expect(page.getByText('Juntando tus cambios')).toBeVisible();
    await expect(page.getByRole('heading', { name: PUBLISH_DONE })).toBeVisible(PUBLISHING);
    const { lastDone } = await (await page.request.get('/api/publicacion')).json();

    await reload(page);
    await expect(page.getByRole('heading', { name: 'Tu página está al día' })).toBeVisible();
    const historial = page.getByRole('list', { name: 'Lo que se ha publicado' });
    const primera = historial.getByRole('listitem').first();
    await expect(primera).toContainText(`Publicación ${lastDone.numero}`);
    await expect(primera).toContainText('Ximena publicó');
  });
});

test.describe('Mi perfil (coach)', () => {
  test.use({ storageState: COACH });

  test('ve cómo sale hoy en la página y no puede publicar', async ({ page }) => {
    await visit(page, '/panel/mi-perfil');
    await expect(page.getByRole('heading', { name: 'Así te ven en LÜMA', level: 1 })).toBeVisible();
    // La coach no publica: no ve el botón, la barra de Publicar ni la tarjeta de Inicio.
    await expect(page.getByRole('link', { name: /^Publicar/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Publicar/ })).toHaveCount(0);
    await visit(page, '/panel');
    await expect(page.getByRole('link', { name: /^Publicar/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Publicar/ })).toHaveCount(0);
    await expect(page.getByText('Revisar y publicar')).toHaveCount(0);
    await expect(page.getByText('Publicando tu página…')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Reintentar' })).toHaveCount(0);
  });

  test('no entra a revisar y publicar', async ({ page }) => {
    await visit(page, '/panel/publicar');
    await expect(page.getByRole('heading', { name: 'Esta parte la lleva gerencia' })).toBeVisible();
    await expect(page.getByRole('button', { name: PUBLISH_BUTTON })).toHaveCount(0);
  });
});

test.describe('Publicar con una foto sin descripción (dueña)', () => {
  test.use({ storageState: DUENA });

  test('se puede publicar: la foto sale como decorativa', async ({ page }, info) => {
    // Cambia la galería que comparten los dos proyectos: solo en computadora.
    test.skip(info.project.name !== 'computadora', 'Cambia datos que comparten los dos proyectos: solo en computadora.');
    // Se usa la foto cuadrada 2: si el espacio aún no tiene foto, se sube una y se describe.
    const slot = page.getByRole('region', { name: 'Galería, arriba Inicio' });
    const alt = slot.getByLabel('Descripción', { exact: true });
    const save = async () => {
      await page.getByRole('button', { name: 'Guardar cambios' }).click();
      await expect(page.getByText(SAVED_FOR_PUBLISH, { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Guardar cambios' })).toHaveCount(0);
    };
    await visit(page, '/panel/galeria');
    await page.getByRole('button', { name: /^Galería, arriba/ }).click();
    if ((await alt.count()) === 0) {
      await uploadPhoto(slot, HORIZONTAL);
      await expect(alt).toBeVisible();
      await alt.fill('Reformers frente a la ventana del estudio');
      await save();
    }
    const before = await alt.inputValue();
    await alt.fill('');
    await save();
    try {
      await visit(page, '/panel/publicar');
      await expect(page.getByText('1 foto de la galería no tiene descripción y saldrá como decorativa.', { exact: false })).toBeVisible();
      await expect(page.getByRole('button', { name: PUBLISH_BUTTON })).toBeEnabled();
    } finally {
      // Se deja como estaba (sin publicar nada).
      await visit(page, '/panel/galeria');
      await page.getByRole('button', { name: /^Galería, arriba/ }).click();
      await alt.fill(before);
      if (before !== '') await save();
    }
  });
});

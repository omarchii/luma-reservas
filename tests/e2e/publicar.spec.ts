import { rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { SALE_AL_PUBLICAR } from '../../src/components/publish/listo-publicar';
import { COACH, DUENA, inicioListo, reload, visit } from './helpers';

// El servidor de pruebas lee este archivo (playwright.config): "falla" hace que la publicación termine mal.
// Sin archivo, todo sale bien. Cada prueba lo pone si lo necesita y se borra al terminar.
const SIM = path.resolve(__dirname, '../../.publicar-simulado-e2e');
const PUBLISH_BUTTON = /^Publicar \d+ cambios?$/;
const PHONE_CHANGE = 'Cambió el teléfono del estudio';
// La publicación del simulador dura 2 s; el panel pregunta cada 5 s cómo va.
const PUBLISHING = { timeout: 30_000 };

/** Cambia el teléfono en la hoja de Contacto de Estudio y guarda: queda un cambio por publicar. */
async function cambiarTelefono(page: Page, telefono: string) {
  await visit(page, '/panel/estudio');
  await page.getByRole('button', { name: 'Cambiar contacto' }).click();
  const hoja = page.getByRole('dialog', { name: 'Contacto' });
  await hoja.getByLabel('Teléfono').fill(telefono);
  await hoja.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText(`Listo. ${SALE_AL_PUBLICAR}`, { exact: true })).toBeVisible();
  await expect(hoja).toBeHidden();
}
const telefonoNuevo = () => String(Date.now()).slice(-7).replace(/^(\d{3})(\d{4})$/, '+52 998 $1 $2');
const renglon = (scope: Page | Locator) => scope.getByRole('listitem').filter({ hasText: PHONE_CHANGE });
/** La tarjeta de los cambios sin publicar, en «Te esperan» del Inicio (spec del panel, parte 2, 5.2). */
const tarjetaDePublicar = (page: Page) => page.getByRole('region', { name: /^Te esperan/ }).getByRole('listitem').filter({ hasText: /^Hay \d+ cambios? sin publicar en tu página/ });
/** El aviso de que no se pudo publicar: una frase en tierra que toma el foco. */
const fallo = (p: Page) => p.getByRole('alert').filter({ hasText: 'No se pudo publicar' });

test.describe('publicar (dueña)', () => {
  test.use({ storageState: DUENA });
  // Por si una corrida anterior se cortó y dejó el archivo.
  test.beforeEach(() => rmSync(SIM, { force: true }));
  test.afterEach(() => rmSync(SIM, { force: true }));

  test('revisa, regresa, deshace y publica', async ({ page }) => {
    const telefono = telefonoNuevo();
    await cambiarTelefono(page, telefono);
    await visit(page, '/panel/publicar');
    await expect(page.getByRole('heading', { level: 1, name: 'Publicar' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: /cambios? por publicar$/ })).toBeVisible();
    await expect(renglon(page)).toBeVisible();

    // «Regresar» pregunta antes; «Sí, regresarlo» lo regresa.
    await renglon(page).getByRole('button', { name: /^Regresar: / }).click();
    const pregunta = page.getByRole('dialog', { name: '¿Regresar este cambio?' });
    await expect(pregunta).toBeVisible();
    await pregunta.getByRole('button', { name: 'Sí, regresarlo' }).click();
    await expect(page.getByText('El teléfono quedó como está en tu página.')).toBeVisible();
    await expect(renglon(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Listo, quedó como lo tenías.')).toBeVisible();
    await expect(renglon(page)).toBeVisible();

    await expect(page.getByText('Antes de publicar:')).toHaveCount(0);
    await page.getByRole('button', { name: PUBLISH_BUTTON }).click();
    await expect(page.getByRole('button', { name: 'Publicando…' })).toBeVisible();
    const hecho = page.getByRole('heading', { name: 'Ya va en camino' });
    await expect(hecho).toBeVisible(PUBLISHING);
    await expect(hecho).toBeFocused();

    const site = await (await page.request.get('/api/public/site')).json();
    expect(site.estudio.contacto.telefono).toBe(telefono);

    // Ya no queda nada: al volver a entrar, la página está al día.
    await reload(page);
    await expect(page.getByRole('heading', { name: 'Tu página está al día' })).toBeVisible();
  });

  test('«No, dejarlo» no regresa nada', async ({ page }) => {
    await cambiarTelefono(page, telefonoNuevo());
    await visit(page, '/panel/publicar');
    await renglon(page).getByRole('button', { name: /^Regresar: / }).click();
    const pregunta = page.getByRole('dialog', { name: '¿Regresar este cambio?' });
    await expect(pregunta).toBeVisible();
    await pregunta.getByRole('button', { name: 'No, dejarlo' }).click();
    await expect(pregunta).toBeHidden();
    await expect(renglon(page)).toBeVisible();
    await reload(page);
    await expect(renglon(page)).toBeVisible();
  });

  test('si falla, los cambios siguen y se puede reintentar', async ({ page }) => {
    await cambiarTelefono(page, telefonoNuevo());
    writeFileSync(SIM, 'falla');
    await visit(page, '/panel/publicar');
    await page.getByRole('button', { name: PUBLISH_BUTTON }).click();
    await expect(fallo(page)).toBeVisible(PUBLISHING);
    await expect(fallo(page)).toBeFocused();
    await expect(renglon(page)).toBeVisible();

    // Al volver a entrar, el mismo aviso dice que la última vez falló y se puede publicar otra vez.
    await reload(page);
    await expect(fallo(page)).toBeVisible();
    await expect(renglon(page)).toBeVisible();
    await page.getByRole('button', { name: PUBLISH_BUTTON }).click();
    await expect(page.getByRole('button', { name: 'Publicando…' })).toBeVisible();
    // Al volver a intentar, el aviso de la vez pasada se va; regresa, con el foco, porque esta vez también falla.
    await expect(fallo(page)).toHaveCount(0);
    await expect(fallo(page)).toBeVisible(PUBLISHING);
    await expect(fallo(page)).toBeFocused();

    rmSync(SIM, { force: true });
    await page.getByRole('button', { name: PUBLISH_BUTTON }).click();
    await expect(page.getByRole('heading', { name: 'Ya va en camino' })).toBeVisible(PUBLISHING);
  });

  test('en computadora, arriba ya no hay Publicar', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Solo computadora');
    await cambiarTelefono(page, telefonoNuevo());
    await visit(page, '/panel');
    await expect(page.getByRole('region', { name: 'Barra de arriba' }).getByRole('button', { name: /^Publicar/ })).toHaveCount(0);
  });

  test('si «Te esperan» falló, al volver a leerla sigue la tarjeta de los cambios sin publicar', async ({ page }) => {
    await cambiarTelefono(page, telefonoNuevo());
    await visit(page, '/panel/muestrario/inicio?estado=te-esperan');
    await page.getByRole('region', { name: 'Te esperan' }).getByRole('button', { name: 'Intentar de nuevo' }).click();
    await expect(tarjetaDePublicar(page)).toBeVisible();
  });

  // En el Inicio, el panel lateral se abre desde la tarjeta «Hay N cambios sin publicar en tu página» de «Te esperan».

  test('en computadora, el panel lateral se abre desde el Inicio', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Solo computadora');
    await cambiarTelefono(page, telefonoNuevo());
    await visit(page, '/panel');
    const abrir = tarjetaDePublicar(page).getByRole('button', { name: 'Revisar' });
    await abrir.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: /cambios? por publicar$/ })).toBeVisible();
    await expect(renglon(dialog)).toBeVisible();
    await dialog.getByRole('button', { name: 'Cerrar' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(abrir).toBeFocused();
  });

  test('en computadora, Inicio abre el panel y "Volver al inicio" lo cierra', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Solo computadora');
    await cambiarTelefono(page, telefonoNuevo());
    await visit(page, '/panel');
    // La tarjeta dice cuántos cambios esperan; cuáles son se ve en el panel lateral.
    await tarjetaDePublicar(page).getByRole('button', { name: 'Revisar' }).click();
    const dialog = page.getByRole('dialog');
    await expect(renglon(dialog)).toBeVisible();
    await dialog.getByRole('button', { name: PUBLISH_BUTTON }).click();
    await expect(dialog.getByRole('heading', { name: 'Ya va en camino' })).toBeVisible(PUBLISHING);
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

  test('después de publicar, el historial muestra la publicación nueva arriba, con cuántos cambios llevó', async ({ page }) => {
    await cambiarTelefono(page, telefonoNuevo());
    await visit(page, '/panel/publicar');
    await page.getByRole('button', { name: PUBLISH_BUTTON }).click();
    // Mientras se publica, el botón lo dice. Igual de seguro: el simulador tarda 2 s y el panel pregunta cada 5 s.
    await expect(page.getByRole('button', { name: 'Publicando…' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Ya va en camino' })).toBeVisible(PUBLISHING);
    const { lastDone } = await (await page.request.get('/api/publicacion')).json();

    await reload(page);
    await expect(page.getByRole('heading', { name: 'Tu página está al día' })).toBeVisible();
    const historial = page.getByRole('list', { name: 'Lo que se ha publicado' });
    const primera = historial.getByRole('listitem').first();
    await expect(primera).toContainText(`Publicación ${lastDone.numero}`);
    await expect(primera).toHaveText(/· \d+ cambios?$/);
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
    await inicioListo(page);
    await expect(page.getByRole('region', { name: /^Te esperan/ })).toBeVisible();
    await expect(tarjetaDePublicar(page)).toHaveCount(0);
    await expect(page.getByText(/publicando/i)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Reintentar' })).toHaveCount(0);
  });

  test('no entra a revisar y publicar', async ({ page }) => {
    await visit(page, '/panel/publicar');
    await expect(page.getByRole('heading', { name: 'Esta parte no está en tu cuenta' })).toBeVisible();
    await expect(page.getByRole('button', { name: PUBLISH_BUTTON })).toHaveCount(0);
  });
});

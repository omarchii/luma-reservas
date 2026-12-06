import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

/*
 * Escríbenos (tarea 13 del 2f; dibujo `esc3` y `esc3pc`, 2026-12-02). Los datos del estudio son los de arranque de
 * «Datos del estudio» (los carga la preparación de las pruebas): aquí se pueden escribir, en la app no.
 */

const HOLA = 'Hola%2C%20soy%20Sof%C3%ADa%20Mart%C3%ADnez.';

/** El botón de un tema (el renglón que se abre). */
const tema = (page: Page, nombre: string) => page.getByRole('button', { name: new RegExp(`^${nombre}`) });

/** Lo de dentro de un tema abierto (`aria-controls`). */
async function dentroDe(page: Page, nombre: string) {
  const id = await tema(page, nombre).getAttribute('aria-controls');
  return page.locator(`[id="${id}"]`);
}

test.describe('con cuenta', () => {
  test.use({ storageState: ALUMNA });

  test('cada tema se abre con lo que quizá ya lo resuelve y el WhatsApp con el mensaje escrito', async ({ page }) => {
    await visit(page, '/cuenta/escribenos');
    await expect(page.getByRole('heading', { level: 1, name: '¿En qué te ayudamos?' })).toBeVisible();
    for (const t of ['Un pago o mi paquete', 'Cambiar o cancelar una clase', 'Una lesión o embarazo', 'Otra cosa']) {
      await expect(tema(page, t)).toHaveAttribute('aria-expanded', 'false');
    }
    await revisarAccesibilidad(page);

    await tema(page, 'Cambiar o cancelar una clase').click();
    await expect(tema(page, 'Cambiar o cancelar una clase')).toHaveAttribute('aria-expanded', 'true');
    const clase = await dentroDe(page, 'Cambiar o cancelar una clase');
    await expect(clase.getByText('Quizá ya está aquí')).toBeVisible();
    await expect(clase.getByRole('link', { name: /^Cambiar o cancelar Sin costo hasta 6 horas antes, en Mis clases/ })).toHaveAttribute('href', '/mis-clases');
    const wa = clase.getByRole('link', { name: 'Escribir por WhatsApp' });
    await expect(wa).toHaveAttribute('href', new RegExp(`^https://wa\\.me/529984078307\\?text=${HOLA}%20Necesito%20ayuda%20con%20`));
    await expect(wa).toHaveAttribute('target', '_blank');
    await expect(clase.getByText(/^Tu mensaje ya va empezado: «Hola, soy Sofía Martínez\. Necesito ayuda con /)).toBeVisible();

    // Se abre uno a la vez: abrir otro cierra el de antes.
    await tema(page, 'Una lesión o embarazo').click();
    await expect(tema(page, 'Cambiar o cancelar una clase')).toHaveAttribute('aria-expanded', 'false');
    const salud = await dentroDe(page, 'Una lesión o embarazo');
    await expect(salud.getByRole('link', { name: 'Anotarlo tú misma En Mis datos; solo lo ven tu coach y la gerencia' })).toHaveAttribute('href', '/cuenta/salud');

    // Su paquete con su saldo de hoy (las demás pruebas reservan con ella: el número cambia).
    await tema(page, 'Un pago o mi paquete').click();
    const paquete = await dentroDe(page, 'Un pago o mi paquete');
    await expect(paquete.getByRole('link', { name: /^Tu paquete (Vence el \d{1,2} de [a-z]+ y te quedan? \d+|Ilimitado, vence el .+|Ya no te quedan clases)$/ })).toHaveAttribute('href', '/mis-clases');

    // «Otra cosa» no trae ligas: solo el mensaje abierto.
    await tema(page, 'Otra cosa').click();
    const otra = await dentroDe(page, 'Otra cosa');
    await expect(otra.getByText('Quizá ya está aquí')).toHaveCount(0);
    await expect(otra.getByText('Tu mensaje ya va empezado: «Hola, soy Sofía Martínez.»')).toBeVisible();
    await expect(otra.getByRole('link', { name: 'Escribir por WhatsApp' })).toHaveAttribute('href', `https://wa.me/529984078307?text=${HOLA}%20`);
    await revisarAccesibilidad(page);

    // Y se cierra otra vez.
    await tema(page, 'Otra cosa').click();
    await expect(tema(page, 'Otra cosa')).toHaveAttribute('aria-expanded', 'false');
    await expect(otra.getByRole('link', { name: 'Escribir por WhatsApp' })).toBeHidden();
  });

  test('en celular: regresar a Cuenta y, abajo, «¿Prefieres llamar?» con el número sin lada', async ({ page }) => {
    test.skip(esComputadora(page), 'En computadora el teléfono va en la columna del estudio');
    await visit(page, '/cuenta/escribenos');
    await expect(page.getByRole('link', { name: 'Regresar a Cuenta' })).toHaveAttribute('href', '/cuenta');
    await expect(page.getByText('¿Prefieres llamar?')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Llamar al 998 407 8307' })).toHaveAttribute('href', 'tel:+529984078307');
    await expect(page.getByRole('complementary', { name: 'El estudio' })).toBeHidden();
    // La barra de abajo, con Cuenta encendida.
    await expect(page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Cuenta' })).toHaveAttribute('aria-current', 'page');
  });

  test('en computadora: la columna del estudio con la foto y tres renglones que se tocan', async ({ page }) => {
    test.skip(!esComputadora(page), 'En celular no hay columna');
    await visit(page, '/cuenta/escribenos');
    const estudio = page.getByRole('complementary', { name: 'El estudio' });
    await expect(estudio.getByRole('img', { name: 'El salón del estudio, con sus espejos de arco' })).toBeVisible();
    await expect(estudio.getByRole('heading', { level: 2, name: 'Aquí estamos.' })).toBeVisible();
    const chat = estudio.getByRole('link', { name: 'WhatsApp 998 407 8307 Abrir el chat' });
    await expect(chat).toHaveAttribute('href', `https://wa.me/529984078307?text=${HOLA}%20`);
    await expect(chat).toHaveAttribute('target', '_blank');
    await expect(estudio.getByRole('link', { name: 'Teléfono 998 407 8307 Llamar' })).toHaveAttribute('href', 'tel:+529984078307');
    const mapa = estudio.getByRole('link', { name: /^Dónde Av\. Las Torres .+ Cancún Abrir en Maps$/ });
    await expect(mapa).toHaveAttribute('href', 'https://maps.app.goo.gl/c5hfiXKgQQLLyUUUA');
    await expect(mapa).toHaveAttribute('target', '_blank');
    // El teléfono de abajo es solo de celular.
    await expect(page.getByText('¿Prefieres llamar?')).toBeHidden();
    await expect(page.getByRole('link', { name: 'Cuenta', exact: true }).filter({ visible: true }).first()).toHaveAttribute('href', '/cuenta');
    await revisarAccesibilidad(page);
  });

  test('Tu cuenta lleva a Escríbenos', async ({ page }) => {
    await visit(page, '/cuenta');
    const liga = page.getByRole('link', { name: /^Escríbenos Te contestamos por WhatsApp/ }).filter({ visible: true });
    await expect(liga).toHaveAttribute('href', '/cuenta/escribenos');
    await liga.click();
    await expect(page.getByRole('heading', { level: 1, name: '¿En qué te ayudamos?' })).toBeVisible();
  });
});

test.describe('sin cuenta', () => {
  test('primero Entrar, y de regreso a Escríbenos', async ({ page }) => {
    await visit(page, '/cuenta/escribenos');
    await expect(page).toHaveURL(/\/entrar\?volver=%2Fcuenta%2Fescribenos$/);
  });
});

import { expect, test, type Locator, type Page } from '@playwright/test';
import { ALUMNA, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

/*
 * Escríbenos (tarea 13 del 2f; dibujo `esc3` y `esc3pc`, 2026-12-02). Los datos del estudio salen de «Datos del
 * estudio», y las pruebas del panel (`contenido.spec.ts`, `publicar.spec.ts`) guardan ahí un teléfono nuevo en la
 * misma base: no se espera un número fijo, sino que el que se ve sea el de la liga (como en `politicas.alumna.ts`).
 */

const HOLA = 'Hola%2C%20soy%20Sof%C3%ADa%20Mart%C3%ADnez.';
/** Un número de México sin lada, como lo enseña la app: «998 407 8307». */
const NUMERO = String.raw`\d{3} \d{3} \d{4}`;
/** El chat de WhatsApp con el saludo; el número es el que tenga hoy el estudio. */
const chatCon = (resto: string) => new RegExp(String.raw`^https://wa\.me/52\d{10}\?text=` + HOLA + resto);
/** Lo que va de `tel:` o `wa.me/` para el número que se ve («998 407 8307» → «529984078307»). */
const conLada = (visto: string) => '52' + visto.replace(/ /g, '');

/** Saca el número del nombre de una liga y revisa que su `href` lleve ese mismo número. */
async function numeroDe(liga: Locator, nombre: RegExp) {
  await expect(liga).toHaveAccessibleName(nombre);
  return (await liga.textContent())!.match(new RegExp(NUMERO))![0];
}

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
    // El tema del paquete con el ícono de paquete de toda la app: dos capas (`Layers2`, E18).
    await expect(tema(page, 'Un pago o mi paquete').locator('svg').first()).toHaveClass(/(^|\s)lucide-layers-2(\s|$)/);
    await revisarAccesibilidad(page);

    await tema(page, 'Cambiar o cancelar una clase').click();
    await expect(tema(page, 'Cambiar o cancelar una clase')).toHaveAttribute('aria-expanded', 'true');
    const clase = await dentroDe(page, 'Cambiar o cancelar una clase');
    await expect(clase.getByText('Quizá ya está aquí')).toBeVisible();
    await expect(clase.getByRole('link', { name: /^Cambiar o cancelar Sin costo hasta 6 horas antes, en Mis clases/ })).toHaveAttribute('href', '/mis-clases');
    const wa = clase.getByRole('link', { name: 'Escribir por WhatsApp' });
    await expect(wa).toHaveAttribute('href', chatCon('%20Necesito%20ayuda%20con%20'));
    await expect(wa).toHaveAttribute('target', '_blank');
    // A1 del C8: el lector dice que se abre aparte (ya dice WhatsApp; texto escondido, el botón se ve igual).
    await expect(wa).toHaveAccessibleName('Escribir por WhatsApp (se abre aparte)');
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
    await expect(otra.getByRole('link', { name: 'Escribir por WhatsApp' })).toHaveAttribute('href', chatCon('%20$'));
    await revisarAccesibilidad(page);

    // Y se cierra otra vez.
    await tema(page, 'Otra cosa').click();
    await expect(tema(page, 'Otra cosa')).toHaveAttribute('aria-expanded', 'false');
    await expect(otra.getByRole('link', { name: 'Escribir por WhatsApp' })).toBeHidden();
  });

  test('el detalle de cada tema, completo y en renglones parejos (D-60)', async ({ page }) => {
    await visit(page, '/cuenta/escribenos');
    for (const detalle of ['Cobros, recibos, vigencia', 'Si ya pasó el tiempo para hacerlo aquí', 'Para que tu coach lo sepa', 'Lo que necesites']) {
      const texto = page.getByText(detalle, { exact: true });
      await expect(texto).toHaveCSS('text-wrap-style', 'balance');
      expect(await texto.evaluate((el) => el.scrollWidth <= el.clientWidth && getComputedStyle(el).textOverflow !== 'ellipsis'), detalle).toBe(true);
    }
  });

  // Parte G de la 4c (11): el ícono de cambiar va como `cambio` de la línea, la flecha de arriba a la derecha.
  test('«Cambiar o cancelar una clase» con las flechas al derecho', async ({ page }) => {
    await visit(page, '/cuenta/escribenos');
    const tema = page.getByRole('button', { name: /^Cambiar o cancelar una clase/ });
    await expect(tema.locator('svg.lucide-arrow-right-left')).toHaveCount(1);
  });

  test('en celular: regresar a Cuenta y, abajo, «¿Prefieres llamar?» con el número sin lada', async ({ page }) => {
    test.skip(esComputadora(page), 'En computadora el teléfono va en la columna del estudio');
    await visit(page, '/cuenta/escribenos');
    await expect(page.getByRole('link', { name: 'Regresar a Cuenta' })).toHaveAttribute('href', '/cuenta');
    await expect(page.getByText('¿Prefieres llamar?')).toBeVisible();
    const llamar = page.getByRole('link', { name: /^Llamar al / });
    const numero = await numeroDe(llamar, new RegExp(`^Llamar al ${NUMERO}$`));
    await expect(llamar).toHaveAttribute('href', `tel:+${conLada(numero)}`);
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
    // WhatsApp y teléfono pueden ser distintos: cada liga lleva el número que enseña.
    const chat = estudio.getByRole('link', { name: /^WhatsApp / });
    // A1 del C8: lo dicen al lector (texto escondido): WhatsApp «se abre aparte» (ya dice WhatsApp); Maps, «en otra pestaña».
    const whats = await numeroDe(chat, new RegExp(String.raw`^WhatsApp ${NUMERO} Abrir el chat \(se abre aparte\)$`));
    await expect(chat).toHaveAttribute('href', `https://wa.me/${conLada(whats)}?text=${HOLA}%20`);
    await expect(chat).toHaveAttribute('target', '_blank');
    const tel = estudio.getByRole('link', { name: /^Teléfono / });
    const numero = await numeroDe(tel, new RegExp(`^Teléfono ${NUMERO} Llamar$`));
    await expect(tel).toHaveAttribute('href', `tel:+${conLada(numero)}`);
    // La dirección en dos renglones (calle y ciudad) y el enlace del mapa que guardó el estudio, o su búsqueda.
    const mapa = estudio.getByRole('link', { name: /^Dónde .+ Abrir en Maps \(se abre en otra pestaña\)$/ });
    await expect(mapa).toHaveAttribute('href', /^https:\/\/(maps\.app\.goo\.gl\/|www\.google\.com\/maps\/search\/)/);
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

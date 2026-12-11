import { expect, test, type Page } from '@playwright/test';
import { DUENA, deslizarParaRegresar, visit } from './helpers';
import { cancelarInvitacion, quitarPuestoConPantalla, tocar, unico } from './puestos-comun';

// Regresar después de guardar, crear, quitar o agregar (spec del panel, sección 4; decisiones 21 y 27): lo que termina se
// cambia por Permisos sin dejar dos Permisos seguidos, y la ✕, el gesto y el botón Atrás salen a la primera. Se toca la ✕ de
// verdad: `goBack` no prueba lo que la ✕ cree que hay detrás. Solo en el teléfono, que es donde hay ✕; cada prueba quita lo suyo.
test.use({ storageState: DUENA });

const AJUSTES_RE = /\/panel\/ajustes$/;
const CUENTA_RE = /\/panel\/usuarios\/[0-9a-f-]{36}$/;
const equis = (page: Page) => page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' });
const lado = (page: Page, nombre: string) => page.getByRole('radiogroup', { name: 'Qué ver' }).getByRole('radio', { name: nombre });
const tarjeta = (page: Page, nombre: string) => page.getByRole('list', { name: 'Puestos' }).getByRole('link', { name: new RegExp(`^${nombre}`) });

/** Ajustes → Permisos, con los toques de la persona (así el navegador y la ✕ tienen de dónde venir). */
async function aPermisos(page: Page) {
  await visit(page, '/panel/ajustes');
  await page.getByRole('link', { name: /^Permisos/ }).click();
  await expect(page).toHaveURL(/\/panel\/usuarios$/);
}
/** Toca la tarjeta de un puesto y espera su página (puesta, no solo la dirección: si no, `tocar` llega antes). */
async function abrirPuesto(page: Page, nombre: string) {
  await tarjeta(page, nombre).click();
  await expect(page).toHaveURL(/\/panel\/usuarios\/puestos\/[^/?]+$/);
  await expect(page.locator('[data-guardar]')).toBeVisible();
}
async function aPuestos(page: Page) {
  await aPermisos(page);
  await lado(page, 'Puestos').click();
  await expect(page).toHaveURL(/\?lado=puestos$/);
}

const REGRESOS = {
  'la ✕': (page: Page) => equis(page).click(),
  'el gesto': (page: Page) => deslizarParaRegresar(page),
  'el botón Atrás': (page: Page) => page.goBack().then(() => undefined),
};

for (const [como, regresar] of Object.entries(REGRESOS)) {
  test(`al crear, guardar y quitar un puesto, ${como} sale a Ajustes a la primera`, async ({ page }, info) => {
    test.skip(info.project.name !== 'telefono', 'La ✕ y el gesto son del teléfono.');
    const nombre = unico('Redes', info);

    // Crear: «Personas» con el puesto en el filtro.
    await aPuestos(page);
    await page.getByRole('link', { name: 'Agregar un puesto' }).click();
    await page.getByLabel('¿Cómo se llama el puesto?').fill(nombre);
    await tocar(page, 'Tu página', 'Editar el equipo');
    await page.evaluate(() => void (document.documentElement.dataset.mismo = 'si'));
    await page.getByRole('button', { name: 'Crear el puesto' }).click();
    await expect(page.getByText(`Listo. «${nombre}» ya está entre tus puestos.`)).toBeVisible();
    await expect(page).toHaveURL(/\/panel\/usuarios\?puesto=p_[a-z0-9]{10}$/);
    await expect(page.getByRole('heading', { name: `Todavía no hay nadie en ${nombre}` })).toBeVisible();
    // Sin recargar el documento: el «Listo» no se pierde.
    await page.waitForTimeout(700);
    await expect(page.locator('html')).toHaveAttribute('data-mismo', 'si');
    await expect(page.getByText(`Listo. «${nombre}» ya está entre tus puestos.`)).toBeVisible();
    await regresar(page);
    await expect(page).toHaveURL(AJUSTES_RE);

    // Guardar: «Puestos», con la tarjeta ya al día.
    await aPuestos(page);
    await expect(tarjeta(page, nombre)).toContainText('Empieza con 1 permiso');
    await abrirPuesto(page, nombre);
    await tocar(page, 'Tu página', 'Editar la galería');
    await page.locator('[data-guardar]').click();
    await expect(page.getByText(`Listo. Guardamos con qué empieza ${nombre}.`)).toBeVisible();
    await expect(page).toHaveURL(/\/panel\/usuarios\?lado=puestos$/);
    await expect(tarjeta(page, nombre)).toContainText('Empieza con 2 permisos');
    await regresar(page);
    await expect(page).toHaveURL(AJUSTES_RE);

    // Quitar: «Puestos», ya sin la tarjeta.
    await aPuestos(page);
    await abrirPuesto(page, nombre);
    await page.getByRole('button', { name: 'Quitar este puesto' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Sí, quitarlo' }).click();
    await expect(page.getByText(`Listo. Quitamos el puesto de ${nombre}.`)).toBeVisible();
    await expect(page).toHaveURL(/\/panel\/usuarios\?lado=puestos$/);
    await expect(lado(page, 'Puestos')).toHaveAttribute('aria-checked', 'true');
    await expect(tarjeta(page, 'Recepción')).toBeVisible();
    await expect(tarjeta(page, nombre)).toHaveCount(0);
    await regresar(page);
    await expect(page).toHaveURL(AJUSTES_RE);
  });
}

test('al guardar, Permisos vuelve como estaba: «Puestos» y, en «Personas», el filtro que tenía (decisión 21)', async ({ page }, info) => {
  test.skip(info.project.name !== 'telefono', 'Basta con un tamaño: el regreso es el mismo.');
  await aPermisos(page);
  await page.getByRole('button', { name: /^Cuáles ver:/ }).click();
  await page.getByRole('dialog', { name: 'Cuáles ver' }).getByRole('button', { name: /^Recepción/ }).click();
  await expect(page).toHaveURL(/\?puesto=recepcion$/);
  await lado(page, 'Puestos').click();
  await abrirPuesto(page, 'Recepción');
  // Se prende y, al regresar, se deja como estaba: Recepción es de todas las pruebas.
  for (let vez = 0; vez < 2; vez++) {
    await tocar(page, 'Tu página', 'Editar la galería');
    await page.locator('[data-guardar]').click();
    await expect(page).toHaveURL(/\/panel\/usuarios\?lado=puestos&puesto=recepcion$/);
    await abrirPuesto(page, 'Recepción');
  }
  await equis(page).click();
  await lado(page, 'Personas').click();
  await expect(page.getByRole('button', { name: /^Cuáles ver: Recepción/ })).toBeVisible();
  await equis(page).click();
  await expect(page).toHaveURL(AJUSTES_RE);
});

test('un segundo toque a la ✕ mientras carga Permisos no se lo salta', async ({ page }, info) => {
  test.skip(info.project.name !== 'telefono', 'La ✕ es del teléfono.');
  const nombre = unico('Ventas', info);
  await aPuestos(page);
  await page.getByRole('link', { name: 'Agregar un puesto' }).click();
  await page.getByLabel('¿Cómo se llama el puesto?').fill(nombre);
  await tocar(page, 'Tu página', 'Editar el equipo');
  // Permisos tarda en llegar: la página ya guardada sigue a la vista, con su ✕.
  let soltar = () => {};
  const espera = new Promise<void>((ok) => (soltar = ok));
  let pedida = 0;
  await page.route(
    (url) => url.pathname === '/panel/usuarios',
    async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      pedida += 1;
      await espera;
      await route.continue();
    },
  );
  await page.getByRole('button', { name: 'Crear el puesto' }).click();
  await expect(page.getByText(`Listo. «${nombre}» ya está entre tus puestos.`)).toBeVisible();
  await expect.poll(() => pedida).toBeGreaterThan(0);
  await expect(page.getByRole('heading', { level: 1, name: 'Puesto nuevo' })).toBeVisible();
  await equis(page).click();
  await page.waitForTimeout(300);
  soltar();
  await expect(page).toHaveURL(/\/panel\/usuarios\?puesto=p_[a-z0-9]{10}$/);
  await page.waitForTimeout(700);
  await expect(page).toHaveURL(/\/panel\/usuarios\?puesto=p_[a-z0-9]{10}$/);
  await page.unrouteAll({ behavior: 'wait' });
  await quitarPuestoConPantalla(page, new URL(page.url()).searchParams.get('puesto')!);
});

for (const como of ['desde la lista', 'con su liga directa'] as const) {
  test(`agregar persona ${como}: cerrar su cuenta lleva a Permisos`, async ({ page }, info) => {
    test.skip(info.project.name !== 'telefono', 'La ✕ es del teléfono.');
    if (como === 'desde la lista') {
      await aPermisos(page);
      await page.getByRole('button', { name: /^Cuáles ver:/ }).click();
      await page.getByRole('dialog', { name: 'Cuáles ver' }).getByRole('button', { name: /^Coaches/ }).click();
      await page.getByRole('link', { name: 'Agregar persona' }).click();
    } else {
      // Como una pestaña en la que se pega la liga: atrás no hay nada del panel.
      await page.goto('about:blank');
      await visit(page, '/panel/usuarios/nueva');
    }
    const nombre = como === 'desde la lista' ? 'Nora' : 'Olga';
    await page.getByLabel('Nombre', { exact: true }).fill(nombre);
    await page.getByLabel('Correo', { exact: true }).fill(`${nombre.toLowerCase()}-${Date.now()}@prueba.mx`);
    await page.getByRole('button', { name: 'Mandar invitación' }).click();
    await expect(page).toHaveURL(CUENTA_RE);
    const cuenta = new URL(page.url()).pathname;
    const hoja = page.getByRole('dialog', { name: nombre });
    await expect(hoja).toBeVisible();
    await hoja.getByRole('button', { name: 'Cerrar' }).first().click();
    await expect(page).toHaveURL(como === 'desde la lista' ? /\/panel\/usuarios\?puesto=coach$/ : /\/panel\/usuarios$/);
    await expect(page.getByRole('link', { name: new RegExp(nombre) }).first()).toBeVisible();
    if (como === 'desde la lista') {
      await equis(page).click();
      await expect(page).toHaveURL(AJUSTES_RE);
    }
    await visit(page, cuenta);
    await cancelarInvitacion(page, nombre);
  });
}

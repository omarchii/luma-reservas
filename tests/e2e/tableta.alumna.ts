import { expect, test, type Locator, type Page } from '@playwright/test';
import { ALUMNA, abrirUnaClase, cuentaNueva, llenarDatos, pedirCodigo, visit } from './alumna-helpers';

/**
 * D-58 (2026-12-08): bajo 1024 la app sigue siendo la del celular, pero su contenido no pasa de 560 px y va al centro.
 * La barra de abajo sigue de orilla a orilla con sus botones en 544 al centro. Las hojas, desde 600, son una ventana de
 * 520 al centro, sin manija, como en computadora (D-61, 2026-12-09). Desde 600 la tira de días enseña 7 y las casillas del código van en un bloque de 376. A 390 nada cambia.
 * Corre solo con el celular (Pixel 7): los anchos los pone cada prueba.
 */
const caja = async (l: Locator) => (await l.boundingBox())!;

async function ancho(page: Page, w: number) {
  await page.setViewportSize({ width: w, height: 1024 });
}

test.describe('Tableta (D-58)', () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== 'alumna-telefono', 'Los anchos de tableta se prueban con el celular');
  });

  test.describe('con cuenta', () => {
    test.use({ storageState: ALUMNA });

    test('a 768 la columna mide 560 al centro y la barra lleva sus botones en 544; a 390 nada cambia', async ({ page }) => {
      await ancho(page, 768);
      await visit(page, '/');
      const columna = await caja(page.locator('[data-alumna]'));
      expect(columna.width).toBe(560);
      expect(columna.x).toBe(104);
      const barra = page.getByRole('navigation', { name: 'Secciones' });
      expect((await caja(barra)).width).toBe(768);
      const botones = barra.getByRole('link');
      const primero = await caja(botones.first());
      const ultimo = await caja(botones.last());
      // La rejilla de 544 al centro: de 112 a 656.
      expect(primero.x).toBe(112);
      expect(ultimo.x + ultimo.width).toBe(656);
      // La tira de días enseña 7, (520 − 48) / 7; con más de 7 días, 7 y medio: (520 − 56) / 7.5.
      const dias = page.getByRole('group', { name: 'Días' }).getByRole('button');
      const masDeSiete = (await dias.count()) > 7;
      expect((await caja(dias.first())).width).toBeCloseTo(masDeSiete ? 464 / 7.5 : 472 / 7, 0);

      await ancho(page, 390);
      await expect.poll(async () => (await caja(page.locator('[data-alumna]'))).width).toBe(390);
      // A 390 la barra flota (`e-bar-*` de la 4c): 12 de orilla y 6 de relleno.
      expect((await caja(botones.first())).x).toBe(18);
      // A 390 la tira sigue con 6: (350 − 40) / 6.
      expect((await caja(dias.first())).width).toBeCloseTo(310 / 6, 0);

      // En computadora la columna no lleva el tope de 560.
      await page.setViewportSize({ width: 1280, height: 800 });
      await expect.poll(async () => (await caja(page.locator('[data-alumna]'))).width).toBe(1280);
      await expect(page.locator('[data-alumna]')).toHaveCSS('max-width', 'none');
    });

    // Reserva hecha a 768 (72 de arriba y foto de 190) se prueba en reservar.alumna.ts: la reserva de Sofía que ya existe
    // no tiene liga en el horario, y reservar otra aquí cambiaría lo que cuentan las demás pruebas de Sofía.
  });

  /** La manija (en una hoja que no se cierra, como Conócete, también se ve, pero no arrastra). */
  const manija = (hoja: Locator) => hoja.locator('> div[aria-hidden].touch-none');
  /** La ventana al centro: 520 de ancho, el mismo aire arriba y abajo, 32/36/28 de relleno, las cuatro esquinas de 24 y sin manija. */
  async function esVentana(page: Page, hoja: Locator) {
    const { width, height } = page.viewportSize()!;
    await expect(hoja).toHaveCSS('translate', 'none');
    const h = await caja(hoja);
    expect(h.width).toBe(520);
    expect(h.x).toBe((width - 520) / 2);
    expect(Math.abs(h.y - (height - h.height) / 2)).toBeLessThanOrEqual(1);
    expect(h.height).toBeLessThanOrEqual(height * 0.9 + 1);
    await expect(hoja).toHaveCSS('padding', '32px 36px 28px');
    await expect(hoja).toHaveCSS('border-radius', '24px');
    await expect(manija(hoja)).toBeHidden();
  }
  /** La hoja de celular: pegada abajo, de orilla a orilla, con su manija. */
  async function esHoja(page: Page, hoja: Locator) {
    const { width, height } = page.viewportSize()!;
    await expect.poll(async () => (await caja(hoja)).y + (await caja(hoja)).height).toBeCloseTo(height, 0);
    expect(await caja(hoja)).toMatchObject({ x: 0, width });
    await expect(hoja).toHaveCSS('border-radius', '24px 24px 0px 0px');
    await expect(manija(hoja)).toBeVisible();
  }

  test.describe('con cuenta, las hojas de la 4c (tercera página)', () => {
    test.use({ storageState: ALUMNA });

    test('a 768 «Elige tu lugar.» es la ventana de 520, sin la nota de llegar y cancelar; «Tu celular», también y sin ✕', async ({ page }) => {
      await ancho(page, 768);
      await visit(page, '/');
      // El día 3 es el de «cerrar» en reservar.alumna.ts: aquí tampoco se reserva.
      await abrirUnaClase(page, 3);
      const lugar = page.getByRole('dialog');
      await expect(lugar.getByRole('heading', { name: 'Elige tu lugar.' })).toBeVisible();
      await esVentana(page, lugar);
      await expect(lugar.getByText(/minutos? antes\.|Llega puntual\./)).toHaveCount(0);
      await expect(lugar.getByText(/^Usa (1 de tus \d+ clases|tu última clase)$|^Va con tu Ilimitado$/)).toBeVisible();

      await visit(page, '/cuenta/datos');
      await page.getByRole('button', { name: 'Cambiar celular' }).click();
      const cel = page.getByRole('dialog', { name: 'Tu celular' });
      await esVentana(page, cel);
      await expect(cel.getByRole('button', { name: 'Cerrar' })).toHaveCount(0);
      await expect(cel.getByRole('button', { name: 'Cancelar' })).toBeVisible();
    });
  });

  test('de 600 a 1023 la hoja de Entrar es una ventana de 520 al centro y el código va en 376; a 599 y 390, la hoja de abajo', async ({ page }) => {
    await ancho(page, 768);
    await visit(page, '/entrar');
    const hoja = page.getByRole('dialog');
    await expect(hoja).toBeVisible();
    for (const w of [768, 600, 1023]) {
      await ancho(page, w);
      await esVentana(page, hoja);
    }
    await ancho(page, 599);
    await esHoja(page, hoja);
    await ancho(page, 768);

    await pedirCodigo(page, 'tableta@prueba.mx');
    const casillas = await caja(page.getByLabel('Tu código de 6 números').locator('xpath=..'));
    expect(casillas.width).toBe(376);
    expect(casillas.x).toBe(196);
    const cambiar = await caja(hoja.getByRole('button', { name: 'Cambiar correo' }));
    // «Reenviar…» y «Cambiar correo», juntas al centro de la hoja (384) y a 40 px una de otra (D-60).
    const reenviar = await caja(hoja.getByText(/^Reenviar en 0:\d\d$/));
    expect(cambiar.x - (reenviar.x + reenviar.width)).toBeCloseTo(40, 0);
    expect((reenviar.x + cambiar.x + cambiar.width) / 2).toBeCloseTo(384, 0);

    await ancho(page, 390);
    await esHoja(page, hoja);
    // La hoja del celular deja 20 px por lado (E19, `e-hoj-cod-390` de la 4c).
    expect((await caja(page.getByLabel('Tu código de 6 números').locator('xpath=..'))).width).toBe(350);
  });

  test('a 768 la hoja alta (Conócete) también es ventana: no pasa del 90 % y se desplaza por dentro; a 390 no pasa de 85 %', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 560 });
    const hoja = await cuentaNueva(page, 'tableta-conocete');
    await llenarDatos(hoja);
    // Con «Sí» en la lesión y el aviso de la casilla, «Tu salud» ya no cabe en 560 de alto. (Con «Sí» solo ya cabe: sin
    // «Ahora no, se lo digo a mi coach», 2026-12-11, mide 490.)
    await hoja.getByRole('group', { name: '¿Tienes alguna lesión o molestia?' }).getByRole('button', { name: 'Sí' }).click();
    await hoja.getByLabel('Cuéntanos cuál').fill('Rodilla izquierda, operada en 2024');
    await hoja.getByRole('group', { name: '¿Estás embarazada?' }).getByRole('button', { name: 'No' }).click();
    await hoja.getByRole('button', { name: 'Continuar' }).click();
    await expect(hoja.getByRole('alert').filter({ hasText: 'Marca la casilla para guardar lo de tu salud.' })).toBeVisible();
    await esVentana(page, hoja);
    expect((await caja(hoja)).height).toBeCloseTo(504, 0);
    expect(await hoja.evaluate((h) => h.scrollHeight > h.clientHeight)).toBe(true);

    // En celular la hoja nunca pasa de 85 % del alto (D-64): arriba se sigue viendo de dónde salió; lo que no cabe rueda.
    await page.setViewportSize({ width: 390, height: 560 });
    await esHoja(page, hoja);
    expect((await caja(hoja)).y).toBeCloseTo(84, 0);
    expect(await hoja.evaluate((h) => h.scrollHeight > h.clientHeight)).toBe(true);
  });

  test('a 768, al bajar la lista de países el buscador se queda pegado arriba, de orilla a orilla y con su línea; en celular, a 12 px', async ({ page }) => {
    await ancho(page, 768);
    const hoja = await cuentaNueva(page, 'tableta-paises');
    await hoja.getByRole('button', { name: /^País: México, \+52/ }).click();
    const buscador = page.getByRole('combobox', { name: 'Busca tu país' }).locator('xpath=ancestor::label');
    const flecha = hoja.getByRole('button', { name: 'Regresar a tus datos' });
    await expect(buscador).toBeVisible();
    // Recién abierta (parte F de la 4c): la flecha de 36, el campo de 54 a 12 de ella y la lista a 8, sin línea.
    const [f, b, mx] = await Promise.all([caja(flecha), caja(buscador), caja(page.getByRole('option', { name: /^México/ }))]);
    expect([f.width, b.height, b.width].map(Math.round)).toEqual([36, 54, 448]);
    expect([b.y - f.y - f.height, mx.y - b.y - b.height].map(Math.round)).toEqual([12, 8]);
    // Lo que se ve detrás del buscador: nada, o su fondo con la línea (dónde empieza y termina, contra la ventana).
    const fondo = () =>
      buscador.evaluate((l) => {
        const pieza = l.parentElement!;
        const estilo = getComputedStyle(pieza, '::before');
        if (estilo.content === 'none') return null;
        const p = pieza.getBoundingClientRect();
        const h = pieza.closest('[role="dialog"]')!.getBoundingClientRect();
        const lado = (x: string) => parseFloat(x);
        return {
          arriba: Math.round(p.top + lado(estilo.top) - h.top),
          orillas: [Math.round(p.left + lado(estilo.left) - h.left), Math.round(h.right - p.right + lado(estilo.right))],
          bajoElCampo: Math.round(p.bottom - lado(estilo.bottom) - l.getBoundingClientRect().bottom),
          linea: estilo.borderBottomWidth,
          color: estilo.backgroundColor === getComputedStyle(pieza.closest('[role="dialog"]')!).backgroundColor,
        };
      });
    expect(await fondo()).toBeNull();
    const bajar = (y: number) => hoja.evaluate((h, a) => h.scrollTo(0, a), y);
    await bajar(600);
    await expect.poll(async () => Math.round((await caja(buscador)).y - (await caja(hoja)).y)).toBe(16);
    // 12 bajo el campo y 1 de la línea.
    await expect.poll(fondo).toEqual({ arriba: 0, orillas: [0, 0], bajoElCampo: 13, linea: '1px', color: true });
    await bajar(0);
    await expect.poll(fondo).toBeNull();
    // En celular rueda solo la lista (`e-hoj-pais-*`, como Tus movimientos): la hoja no se mueve, el buscador se queda a
    // la vista donde estaba y la lista se esconde 12 bajo el campo.
    await ancho(page, 390);
    const lista = hoja.getByRole('listbox', { name: 'Países' });
    const arriba = async () => Math.round((await caja(buscador)).y - (await caja(hoja)).y);
    const antes = await arriba();
    await lista.evaluate((l) => l.scrollTo(0, 600));
    await expect.poll(() => lista.evaluate((l) => l.scrollTop)).toBeGreaterThan(0);
    expect(await hoja.evaluate((h) => h.scrollTop)).toBe(0);
    expect(await arriba()).toBe(antes);
    await expect(buscador).toBeInViewport({ ratio: 1 });
    const [l, campo] = await Promise.all([caja(lista), caja(buscador)]);
    expect(Math.round(l.y - campo.y - campo.height)).toBe(12);
  });

  test('«Sin conexión» (página suelta) va en la misma columna de 560; a 390 y en computadora queda igual', async ({ page }) => {
    const marca = page.getByText('LÜMA', { exact: true });
    const medio = page.getByRole('main');
    await ancho(page, 768);
    await page.goto('/sin-conexion');
    // Como en el resto de la app: la columna de 104 a 664 y «LÜMA» a 20 de su orilla.
    await expect.poll(async () => (await caja(marca)).x).toBe(124);
    expect(await caja(medio)).toMatchObject({ x: 104, width: 560 });
    await ancho(page, 1023);
    await expect.poll(async () => (await caja(marca)).x).toBe(251.5);

    // En 1024 exacto ya es la de computadora: 40 de orilla y lo de en medio en 600.
    await ancho(page, 1024);
    await expect.poll(async () => (await caja(marca)).x).toBe(40);
    expect((await caja(medio)).width).toBe(600);

    await ancho(page, 390);
    await expect.poll(async () => (await caja(marca)).x).toBe(20);
    expect(await caja(medio)).toMatchObject({ x: 0, width: 390 });

    // En computadora la cabecera sigue en el contenido de 1120 y lo de en medio en 560 más sus 20 por lado.
    await ancho(page, 1280);
    await expect.poll(async () => (await caja(marca)).x).toBe(80);
    expect((await caja(medio)).width).toBe(600);
  });
});

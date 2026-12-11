import { expect, test } from '@playwright/test';
import { ALUMNA, CARLA, PUERTO, SOFIA, esComputadora, escribirCodigo, pedirCodigo, revisarAccesibilidad, visit } from './alumna-helpers';

test.describe('Tu cuenta', () => {
  test.use({ storageState: ALUMNA });

  test('su nombre, su paquete con fichas y cerrar sesión', async ({ page }) => {
    await visit(page, '/cuenta');
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 1, name: 'Tu cuenta' })).toBeVisible();
    // Su paquete: el número y el texto, juntos en el nombre del enlace que lleva a Paquetes.
    const paquete = main.getByRole('link', { name: /^Tu paquete: \d+ clases? te quedan?, de 12 · vence .+\. Ver paquetes$/ });
    await expect(paquete).toBeVisible();
    await expect(paquete).toHaveAttribute('href', '/paquetes');
    // Las fichas: una por clase del paquete (12), con llenas tantas como el número que dice el enlace.
    const nombre = (await paquete.getAttribute('aria-label')) ?? '';
    const quedan = Number(/^Tu paquete: (\d+)/.exec(nombre)?.[1]);
    expect(quedan).toBeGreaterThan(0);
    await expect(paquete.locator('[data-fichas] > span')).toHaveCount(12);
    await expect(paquete.locator('[data-fichas] > span[data-llena]')).toHaveCount(quedan);
    await expect(main.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
    // Ya no lleva la dirección del estudio.
    await expect(main.getByText(/LÜMA Pilates · .+ · Cancún/)).toHaveCount(0);

    if (esComputadora(page)) {
      // El mosaico: «Hola», su nombre con su correo y su teléfono, «LÜMA en tu celular» con su QR y «Entraste con».
      await expect(main.getByText('Hola, Sofía')).toBeVisible();
      await expect(main.getByText('Sofía Martínez').filter({ visible: true })).toBeVisible();
      await expect(main.getByText(SOFIA, { exact: true }).filter({ visible: true })).toBeVisible();
      await expect(main.getByText('+52 998 214 5530', { exact: true }).filter({ visible: true })).toBeVisible();
      await expect(main.getByText('LÜMA en tu celular', { exact: true })).toBeVisible();
      await expect(main.getByText('Apunta la cámara y ábrela ahí. Te decimos cómo ponerla en tu inicio.')).toBeVisible();
      await expect(main.getByRole('img', { name: /Código QR/ })).toBeVisible();
      await expect(main.getByText(/reservas\.localhost:\d+\/instalar/)).toBeVisible();
      await expect(main.getByText(`Entraste con ${SOFIA}`)).toBeVisible();
      // Tiene una clase reservada: su próxima clase junto al QR.
      await expect(main.getByRole('heading', { name: 'Tu próxima clase' })).toBeVisible();
    } else {
      // En celular no hay QR (ya está en su celular), ni «Hola», ni «Entraste con».
      await expect(main.getByRole('img', { name: /Código QR/ })).toBeHidden();
      await expect(main.getByText('Hola, Sofía')).toBeHidden();
      await expect(main.getByText(/Entraste con/)).toBeHidden();
      await expect(main.getByText('Sofía Martínez').filter({ visible: true })).toBeVisible();
      await expect(page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Cuenta' })).toHaveAttribute('aria-current', 'page');
    }
    await revisarAccesibilidad(page);
  });

  test('el mosaico cabe en la página de 1024 a 1440: cada fila reparte su ancho y nada se sale', async ({ page }) => {
    test.skip(!esComputadora(page), 'El mosaico es de computadora');
    for (const ancho of [1024, 1200, 1280, 1440]) {
      await page.setViewportSize({ width: ancho, height: 900 });
      await visit(page, '/cuenta');
      const lista = page.getByRole('main').getByRole('list').filter({ has: page.getByRole('link', { name: /^Avisos/ }) });
      await expect(lista).toBeVisible();
      const caja = (await lista.boundingBox())!;
      const tarjetas = await lista.getByRole('listitem').evaluateAll((lis) => lis.map((li) => li.getBoundingClientRect()).map((r) => ({ izq: r.left, der: r.right, arriba: Math.round(r.top), ancho: r.width })));
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${ancho}`).toBe(ancho);
      for (const t of tarjetas) expect(t.der, `${ancho}`).toBeLessThanOrEqual(caja.x + caja.width + 0.5);
      // Por fila, partes iguales y la última toca la orilla.
      const filas = Map.groupBy(tarjetas, (t) => t.arriba);
      for (const fila of filas.values()) {
        expect(Math.max(...fila.map((t) => t.ancho)) - Math.min(...fila.map((t) => t.ancho)), `${ancho}`).toBeLessThan(1);
        expect(Math.abs(fila.at(-1)!.der - (caja.x + caja.width)), `${ancho}`).toBeLessThan(1);
      }
    }
  });
});

test.describe('Cerrar sesión', () => {
  // Con su propia cuenta: cerrar la sesión de Sofía dejaría sin sesión a las demás pruebas.
  test('entra, regresa a donde iba, y al salir la sesión deja de valer', async ({ page }) => {
    await visit(page, '/entrar?volver=/cuenta');
    await pedirCodigo(page, CARLA);
    await escribirCodigo(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Tu cuenta' })).toBeVisible();

    // Su cookie, para probar al final que la sesión murió en el servidor y no solo en el navegador.
    const token = (await page.context().cookies()).find((c) => c.name === 'luma-alumna.session_token');
    expect(token).toBeDefined();

    // Lo que Congelar recordaba (la nota puede ser de salud) no se queda en el aparato al salir.
    await page.evaluate(() => sessionStorage.setItem('luma-pausa-borrador', '{"paquete":"x","motivo":"otro","nota":"Una lesión","sel":null}'));

    // «Cerrar sesión» vive en Tu cuenta, en celular y en computadora (el menú de un lado ya no lo trae).
    await page.getByRole('main').getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL(new RegExp(`${PUERTO}/$`));
    await expect(page.getByRole('link', { name: 'Entrar' })).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem('luma-pausa-borrador'))).toBeNull();

    await page.context().addCookies([token!]);
    await page.goto('/cuenta');
    await expect(page).toHaveURL(/\/entrar$/);
  });
});

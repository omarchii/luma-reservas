import { expect, test } from '@playwright/test';
import { ALUMNA, CARLA, PUERTO, SOFIA, esComputadora, escribirCodigo, pedirCodigo, ready, revisarAccesibilidad, visit } from './alumna-helpers';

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
      await expect(main.getByText('+52 998 111 5530', { exact: true }).filter({ visible: true })).toBeVisible();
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

  // Parte G de la 4c (10): manda a-cta-390 de la 3e (`.cu-l.tj` 2 × 16, `.cf` 12 arriba y abajo con su línea arriba).
  test('celular: los renglones con la línea metida 16 y el ícono de 20 en su caja de 24', async ({ page }) => {
    test.skip(esComputadora(page), 'La lista es de celular');
    await visit(page, '/cuenta');
    const tarjeta = page.getByRole('region', { name: 'Tú' }).getByRole('link', { name: /^Mis datos/ }).locator('..');
    const medidas = await tarjeta.evaluate((t) => {
      const caja = t.getBoundingClientRect();
      return [...t.children].map((a, i) => {
        const r = a.getBoundingClientRect();
        const linea = getComputedStyle(a, '::before');
        const [ico, chev] = [...a.querySelectorAll('svg')].map((s) => s.getBoundingClientRect());
        return { i, arriba: Math.round(r.top - caja.top), alto: Math.round(r.height), linea: linea.content === 'none' || linea.display === 'none' ? null : [linea.left, linea.right, linea.height, linea.backgroundColor], ico: [Math.round(ico.left - caja.left), Math.round(ico.width)], chev: Math.round(chev.width), texto: Math.round(a.children[1].getBoundingClientRect().left - caja.left) };
      });
    });
    // 4c, quinta página, grupo 9 (`h-cta-*`, medido en el dibujo): la tarjeta lleva su borde de 1 px transparente, como las
    // de Mis datos (todo se recorre 1 px), y va a 10 de su etiqueta.
    expect(medidas[0]).toMatchObject({ arriba: 3, linea: null, ico: [19, 20], chev: 18, texto: 55 });
    expect(medidas[1]).toMatchObject({ linea: ['16px', '16px', '1px', 'rgba(44, 44, 44, 0.1)'], ico: [19, 20], chev: 18, texto: 55 });
    // Acceso (`k-cta-390`): «Contraseña» es un botón entre Mis datos y Avisos, con las mismas medidas que los demás.
    expect(medidas[2]).toMatchObject({ linea: ['16px', '16px', '1px', 'rgba(44, 44, 44, 0.1)'], ico: [19, 20], chev: 18, texto: 55 });
    await expect(tarjeta).toHaveCSS('border-top-width', '1px');
    await expect(tarjeta).toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)');
    for (const grupo of ['Tú', 'Ayuda']) {
      const region = page.getByRole('region', { name: grupo });
      const hueco = await region.evaluate((r) => r.querySelector(':scope > div')!.getBoundingClientRect().top - r.querySelector('h2')!.getBoundingClientRect().bottom);
      expect(Math.round(hueco), `${grupo}: de la etiqueta a la tarjeta`).toBe(10);
    }
    // 12 + el título (24: C7, a 390 la letra es 16 × 1.5) + 1 + el detalle (20.3) + 12, y 1 más con la línea de arriba.
    expect(medidas.map((m) => m.alto)).toEqual([69, 70, 70]);
  });

  // Comparación de la tanda 4 de la 4c (parte B, 1): a 360 el detalle de «Pon LÜMA en tu inicio» bajaba a dos renglones y la
  // tarjeta crecía 20 px; `h-cta-360` lo deja en uno, cortado con «…».
  test('celular a 360: cada detalle en un renglón, cortado con «…» si no cabe', async ({ page }) => {
    test.skip(esComputadora(page), 'La lista es de celular');
    await page.setViewportSize({ width: 360, height: 740 });
    await visit(page, '/cuenta');
    const detalles = page.getByRole('region', { name: 'Ayuda' }).getByRole('link').locator('span > span:nth-child(2)');
    expect(await detalles.count()).toBeGreaterThan(0);
    for (const d of await detalles.all()) {
      const { alto, linea, corta } = await d.evaluate((x) => ({ alto: x.getBoundingClientRect().height, linea: parseFloat(getComputedStyle(x).lineHeight), corta: getComputedStyle(x).textOverflow }));
      expect(Math.round(alto), await d.textContent() ?? '').toBe(Math.round(linea));
      expect(corta).toBe('ellipsis');
    }
  });

  // Parte G de la 4c (10 y 11): manda a-cta-1280 de la 3e.
  test('computadora: el QR de 72, su dirección en un renglón, «Cerrar sesión» a su medida y el menú a 96', async ({ page }) => {
    test.skip(!esComputadora(page), 'Es de computadora');
    await page.setViewportSize({ width: 1280, height: 800 });
    await visit(page, '/cuenta');
    const celular = page.getByRole('region', { name: 'LÜMA en tu celular' });
    const qr = (await celular.getByRole('img', { name: /Código QR/ }).boundingBox())!;
    expect([qr.width, qr.height]).toEqual([72, 72]);
    const direccion = celular.getByText(/\/instalar$/);
    expect((await direccion.boundingBox())!.height).toBe(18);
    // «Cerrar sesión» a su medida (`.btn.sec` de a-cta-1280): 13 × 32 de relleno y 1 de borde alrededor de su texto. Se
    // mide lo que fija el dibujo y no el ancho total, que cambia con la fuente de cada sistema (173 en Windows, 180 en Linux).
    const boton = page.getByRole('button', { name: 'Cerrar sesión' });
    await expect(boton).toHaveCSS('padding', '13px 32px');
    await expect(boton).toHaveCSS('border-width', '1px');
    const salir = await boton.evaluate((b) => {
      const r = document.createRange();
      r.selectNodeContents(b);
      const caja = b.getBoundingClientRect();
      return { sobra: caja.width - r.getBoundingClientRect().width, alto: caja.height };
    });
    expect(Math.round(salir.sobra), 'el ancho es su texto más 32 + 1 por lado').toBe(66);
    expect(Math.round(salir.alto), '13 + 21 + 13 y su borde').toBe(49);
    // El menú: «LÜMA» en su renglón de 44 a 28 de arriba y el primer botón a 96 (`.lado-m` y `nav` de la línea).
    const menu = page.getByRole('complementary', { name: 'Menú' });
    expect(Math.round((await menu.getByRole('link', { name: 'Reservar' }).boundingBox())!.y)).toBe(96);
    expect(Math.round((await menu.getByText('LÜMA', { exact: true }).boundingBox())!.y)).toBe(28);
  });
});

test.describe('Cerrar sesión, tocado mientras carga', () => {
  test.use({ storageState: ALUMNA });

  test('el toque no se pierde: sale en cuanto React toma la página', async ({ page }) => {
    // El código de la página se detiene hasta después del toque. La salida se corta: la sesión de Sofía la usan otras pruebas.
    let soltar = () => {};
    const suelto = new Promise<void>((ok) => (soltar = ok));
    await page.route(/\/_next\/static\/.*\.js/, async (r) => {
      await suelto;
      await r.continue();
    });
    let salidas = 0;
    await page.route('**/sign-out', (r) => {
      salidas++;
      return r.abort();
    });
    try {
      await page.goto('/cuenta', { waitUntil: 'commit' });
      const main = page.getByRole('main');
      await main.getByRole('button', { name: 'Cerrar sesión' }).click();
      await expect(page.locator('html[data-hydrated]')).toHaveCount(0);
      expect(salidas).toBe(0);
      soltar();
      await expect.poll(() => salidas, { timeout: 30_000 }).toBe(1);
      // Cortada, como sin internet: la frase de siempre, y sigue en Tu cuenta.
      await expect(main.getByRole('alert')).toBeVisible();
      await expect(page).toHaveURL(/\/cuenta$/);
    } finally {
      soltar();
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
    // Entrar carga la página completa: el título ya se ve antes de que React la tome, y un toque ahí se perdía.
    await ready(page);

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
    // Sin sesión, a Entrar con a dónde iba (F7 de la revisión 5a).
    await expect(page).toHaveURL(/\/entrar\?volver=%2Fcuenta$/);
  });
});

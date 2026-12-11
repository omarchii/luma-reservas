import { expect, test } from '@playwright/test';
import { CODIGO, PANEL_URL, PUERTO, aireDelError, aireEntre, correoDe, cuentaNueva, esComputadora, escribirCodigo, llenarDatos, pedirCodigo, revisarAccesibilidad, visit } from './alumna-helpers';

test.describe('Entrar', () => {
  test('sin cuenta se ve el horario, y Entrar va encima', async ({ page }) => {
    await visit(page, '/');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await revisarAccesibilidad(page);

    await page.getByRole('link', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/entrar$/);
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('heading', { name: 'Qué gusto verte.' })).toBeVisible();
    await expect(hoja.getByText('Con tu correo entras a tu cuenta o creas una nueva.')).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Continuar con Google' })).toBeVisible();
    await expect(hoja.getByText(/Al continuar aceptas los/)).toBeVisible();
    // Las ligas abren Términos y privacidad de la app, sin cuenta y en otra pestaña (así no pierde Entrar).
    const [pol] = await Promise.all([page.context().waitForEvent('page'), hoja.getByRole('link', { name: 'Términos' }).click()]);
    await pol.waitForLoadState();
    await expect(pol).toHaveURL(/\/cuenta\/politicas$/);
    await expect(pol.getByRole('heading', { level: 1, name: 'Términos y condiciones' })).toBeVisible();
    await pol.close();
    const privacidad = hoja.getByRole('link', { name: 'Aviso de privacidad' });
    await expect(privacidad).toHaveAttribute('href', '/cuenta/politicas?ver=privacidad');
    // La liga dentro de una frase (D-61): en 600 y sin línea, del tamaño de la frase.
    await expect(privacidad).toHaveCSS('font-weight', '600');
    await expect(privacidad).toHaveCSS('text-decoration-line', 'none');
    await expect(privacidad).toHaveCSS('font-size', '14px');
    // A1 del C8: el lector dice que se abren en otra pestaña (un texto escondido; las ligas se ven igual).
    await expect(hoja.getByRole('link', { name: /^Términos/ })).toHaveAccessibleName('Términos (se abre en otra pestaña)');
    await expect(hoja.getByRole('link', { name: /^Aviso de privacidad/ })).toHaveAccessibleName('Aviso de privacidad (se abre en otra pestaña)');
    await revisarAccesibilidad(page);

    await hoja.getByRole('button', { name: 'Cerrar' }).click();
    await expect(page).toHaveURL(new RegExp(`${PUERTO}/$`));
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('«Escribe tu código» dice dónde buscarlo si no llega', async ({ page }) => {
    await visit(page, '/entrar');
    await pedirCodigo(page, correoDe(page, 'spam'));
    await expect(page.getByText('¿No te llega? Búscalo en Spam o en Promociones.')).toBeVisible();
  });

  test('cuenta nueva: código, Tus datos y Conócete, de punta a punta', async ({ page }) => {
    const correo = correoDe(page, 'nueva');
    await visit(page, '/entrar');
    await pedirCodigo(page, correo);
    await expect(page.getByText(`Lo mandamos a ${correo}.`)).toBeVisible();
    await revisarAccesibilidad(page);

    await escribirCodigo(page);
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
    await expect(hoja.getByText('Paso 1 de 2 · Tus datos')).toBeVisible();
    // Ella ya tiene cuenta: detrás de la hoja el horario no trae «Entrar» (aunque quede oculto para el lector de pantalla).
    await expect(page.getByRole('link', { name: 'Entrar', exact: true, includeHidden: true })).toHaveCount(0);
    await revisarAccesibilidad(page);

    // Sin sus datos no pasa, y dice qué falta junto al campo.
    await hoja.getByRole('button', { name: 'Continuar' }).click();
    await expect(hoja.getByText('Escribe tu nombre.')).toBeVisible();
    await llenarDatos(hoja);

    await expect(hoja.getByText('Paso 2 de 2 · Conócete')).toBeVisible();
    // Conócete ya no lleva liga al Aviso de privacidad (corrección 2): con la sesión a medias, la página la mandaría a Entrar.
    await expect(hoja.getByRole('link', { name: /privacidad/i })).toHaveCount(0);
    await revisarAccesibilidad(page);
    const lesion = hoja.getByRole('group', { name: '¿Tienes alguna lesión o molestia?' });
    await lesion.getByRole('button', { name: 'Sí' }).click();
    await expect(lesion.getByRole('button', { name: 'Sí' })).toHaveAttribute('aria-pressed', 'true');
    await hoja.getByLabel('Cuéntanos cuál').fill('Rodilla derecha operada en 2024');
    await hoja.getByRole('group', { name: '¿Estás embarazada?' }).getByRole('button', { name: 'No' }).click();
    await hoja.getByLabel('Su nombre').fill('Laura Martínez');
    await hoja.getByLabel('Su celular').fill('998 310 2244');

    // Sin la casilla no guarda, y lo dice junto a ella.
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(hoja.getByText('Marca la casilla para guardar tus datos de salud.')).toBeVisible();
    // I15: el aviso de la casilla va a 16 px de su renglón (el renglón es el padre de la casilla, que está oculta a la vista).
    const renglon = hoja.getByRole('checkbox', { name: /Acepto que LÜMA guarde/ }).locator('..');
    const sinPermiso = hoja.getByRole('alert').filter({ hasText: 'Marca la casilla para guardar tus datos de salud.' });
    expect(await aireEntre(renglon, sinPermiso)).toBe(16);
    // C2 de la comparación del 2f: el renglón de la casilla mide 44 px como mínimo (`.casilla{min-height:44px}`).
    expect(Math.round((await renglon.boundingBox())!.height)).toBe(44);
    await hoja.getByText(/Acepto que LÜMA guarde estos datos de salud/).click({ position: { x: 4, y: 4 } });
    await expect(hoja.getByRole('checkbox', { name: /Acepto que LÜMA guarde/ })).toBeChecked();
    await hoja.getByRole('button', { name: 'Guardar' }).click();

    // En celular el título es el día («Hoy, lunes 30»); en computadora, «Horario» (plan del 2c, lectura 19).
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${PUERTO}/$`));
    // Ya terminó la primera vez: Entrar no se le vuelve a enseñar.
    await page.goto('/entrar');
    await expect(page).toHaveURL(new RegExp(`${PUERTO}/$`));
  });

  test('Conócete se puede saltar y no se le vuelve a pedir', async ({ page }) => {
    const hoja = await cuentaNueva(page, 'salta');
    await llenarDatos(hoja);
    await hoja.getByRole('button', { name: 'Ahora no, se lo digo a mi coach' }).click();
    // En celular el título es el día («Hoy, lunes 30»); en computadora, «Horario» (plan del 2c, lectura 19).
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.goto('/entrar');
    await expect(page).toHaveURL(new RegExp(`${PUERTO}/$`));
  });

  test('si cierra a la mitad, al volver sigue en el paso donde se quedó', async ({ page }) => {
    const hoja = await cuentaNueva(page, 'mitad');
    await llenarDatos(hoja);
    await page.goto('/');
    await expect(page).toHaveURL(/\/entrar$/);
    await expect(page.getByRole('heading', { name: 'Cuéntale a tu coach cómo llegas.' })).toBeVisible();
    await expect(page.getByText('Paso 2 de 2 · Conócete')).toBeVisible();
  });

  test('si llegó tocando una clase, Conócete la lleva a elegir su lugar', async ({ page }) => {
    const hoja = await cuentaNueva(page, 'clase', '/entrar?volver=/clase/demo');
    await llenarDatos(hoja);
    await expect(hoja.getByRole('button', { name: 'Guardar y elegir mi lugar' })).toBeVisible();
  });

  test('un código equivocado: las casillas se sacuden y lo dice pegado a ellas', async ({ page }) => {
    await visit(page, '/entrar');
    await pedirCodigo(page, correoDe(page, 'equivocado'));
    // Al pasar de Entrar al código se puede teclear de inmediato: la hoja no le roba el foco al campo.
    await page.keyboard.type('00');
    await expect(page.getByLabel('Tu código de 6 números')).toHaveValue('00');
    await page.keyboard.type('0000');
    const error = page.getByRole('alert').filter({ hasText: 'Mmm, ese código no coincide. ¿Puedes revisarlo de nuevo?' });
    await expect(error).toBeVisible();
    // El mensaje va a la izquierda, junto a su ícono (8 px), y todos sus renglones empiezan en el mismo lugar (`.cod-m`).
    const texto = await error.evaluate((p) => {
      const icono = p.querySelector('svg')!.getBoundingClientRect();
      const rango = document.createRange();
      rango.setStartAfter(p.querySelector('svg')!);
      rango.setEnd(p, p.childNodes.length);
      const lefts = [...rango.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.left));
      return { hueco: Math.min(...lefts) - Math.round(icono.right), lefts: new Set(lefts).size };
    });
    expect(texto).toEqual({ hueco: 8, lefts: 1 });
    const otro = page.getByRole('button', { name: 'Enviarme otro código' });
    await expect(otro).toBeVisible();
    // Las ligas sueltas (D-61): en celular, de 14 px, peso 500, sin línea y con 44 px para el dedo; en computadora, del
    // tamaño de su texto, y la línea se dibuja al pasar.
    for (const liga of [otro, page.getByRole('button', { name: 'Cambiar correo' })]) {
      const ve = await liga.evaluate((b) => {
        const linea = getComputedStyle(b.querySelector('span')!, '::after');
        const { fontSize, fontWeight } = getComputedStyle(b);
        return { fontSize, fontWeight, linea: linea.display === 'none' ? 'ninguna' : linea.transform, alto: b.getBoundingClientRect().height };
      });
      expect(ve).toEqual(
        esComputadora(page) ? { fontSize: '17px', fontWeight: '500', linea: 'matrix(0, 0, 0, 1, 0, 0)', alto: 44 } : { fontSize: '14px', fontWeight: '500', linea: 'ninguna', alto: 44 },
      );
    }
    await escribirCodigo(page, CODIGO);
    await expect(page.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
  });

  // A3 del C8: al acabar «Reenviar en 0:28», el lector dice una vez que ya se puede pedir otro código.
  test('al terminar la espera, avisa que ya se puede pedir otro código', async ({ page }) => {
    await visit(page, '/entrar');
    await pedirCodigo(page, correoDe(page, 'reenviar-aviso'));
    const aviso = page.getByRole('status').filter({ hasText: 'Ya puedes pedir otro código.' });
    await expect(page.getByText(/^Reenviar en 0:\d\d$/)).toBeVisible();
    await expect(aviso).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Enviarme otro código' })).toBeVisible({ timeout: 35_000 });
    await expect(aviso).toHaveCount(1);
    // Escondido: no cambia cómo se ve la hoja.
    await expect(aviso).toHaveClass(/(^| )sr-only( |$)/);
  });

  test('tras un código equivocado el cursor se queda en el cuadro, con los números seleccionados', async ({ page }) => {
    await visit(page, '/entrar');
    await pedirCodigo(page, correoDe(page, 'equivocado-foco'));
    // La carrera de antes (C8): el foco se pedía en un requestAnimationFrame que a veces llegaba con el cuadro aún
    // deshabilitado. Aquí ese frame llega siempre antes de que React pinte: si alguien vuelve a pedirlo así, la prueba falla.
    // Reconoce la función por el texto 'codigo' (el id del cuadro) dentro de ella: si el id pasa a una constante, esta
    // guardia deja de vigilar sin avisar.
    await page.evaluate(() => {
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (cb) => {
        if (!String(cb).includes('codigo')) return raf(cb);
        queueMicrotask(() => cb(performance.now()));
        return 0;
      };
    });
    await escribirCodigo(page, '000000');
    await expect(page.getByRole('alert').filter({ hasText: 'Mmm, ese código no coincide.' })).toBeVisible();
    // Sin tocar nada: el foco ya está en el cuadro y al escribir el primer número reemplaza los seis.
    const cuadro = page.locator('#codigo');
    await expect(cuadro).toBeFocused();
    expect(await cuadro.evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd])).toEqual([0, 6]);
  });

  test('Tus datos no se puede cerrar; «Usar otro correo» la saca de esa cuenta', async ({ page }) => {
    const hoja = await cuentaNueva(page, 'otro-correo');
    await expect(hoja.getByRole('button', { name: 'Cerrar' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(hoja.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
    // Tocar afuera tampoco la cierra.
    await page.mouse.click(8, 8);
    await expect(hoja.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
    await expect(hoja.getByText(correoDe(page, 'otro-correo'))).toBeVisible();

    await hoja.getByRole('button', { name: 'Usar otro correo' }).click();
    await expect(page.getByRole('heading', { name: 'Qué gusto verte.' })).toBeVisible();
    // Ya sin sesión: la dirección sola vuelve a ser el horario sin cuenta.
    await page.goto('/');
    await expect(page).toHaveURL(new RegExp(`${PUERTO}/$`));
  });

  test('la lada: buscador; en celular la hoja cambia a la lista de países y regresa con lo escrito intacto', async ({ page }) => {
    const hoja = await cuentaNueva(page, 'lada-paises');
    await hoja.getByLabel('Nombre', { exact: true }).fill('Renata');
    await hoja.getByLabel('Apellido').fill('Solís');
    await hoja.getByLabel('Celular', { exact: true }).fill('9982145530');
    await hoja.getByLabel('Día').fill('14');
    await hoja.getByLabel('Año').fill('1995');

    await hoja.getByRole('button', { name: /^País: México, \+52/ }).click();
    if (!esComputadora(page)) {
      // En celular no flota nada: la hoja misma pasa a la lista completa.
      await expect(hoja.getByRole('heading', { name: '¿De dónde es tu número?' })).toBeVisible();
      await expect(hoja.getByRole('button', { name: 'Regresar a tus datos' })).toBeVisible();
    }
    const buscador = page.getByRole('combobox', { name: 'Busca tu país' });
    await expect(buscador).toBeVisible();
    await buscador.fill('can');
    await expect(page.getByRole('option', { name: /Canadá/ })).toBeVisible();
    await page.getByRole('option', { name: /Canadá/ }).click();

    await expect(hoja.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
    await expect(hoja.getByRole('button', { name: /^País: Canadá, \+1/ })).toBeFocused();
    await expect(hoja.getByText('+1', { exact: true })).toBeVisible();
    await expect(hoja.getByLabel('Nombre', { exact: true })).toHaveValue('Renata');
    await expect(hoja.getByLabel('Apellido')).toHaveValue('Solís');
    await expect(hoja.getByLabel('Celular', { exact: true })).toHaveValue('998 214 5530');
    await expect(hoja.getByLabel('Día')).toHaveValue('14');
    await expect(hoja.getByLabel('Año')).toHaveValue('1995');
  });

  test('cada dirección tiene su propia entrada', async ({ page }) => {
    await page.goto(`${PANEL_URL}/entrar`);
    await expect(page.locator('#password')).toBeVisible();
    await visit(page, '/entrar');
    await expect(page.getByRole('button', { name: 'Enviarme un código' })).toBeVisible();
    await expect(page.locator('#password')).toHaveCount(0);
  });
});

test.describe('Entrar, con la cuenta en pausa', () => {
  // A1 del C8: Google regresa con su cuenta en pausa; la liga de WhatsApp dice al lector que se abre aparte (ya dice WhatsApp).
  test('«Escribir por WhatsApp» dice que se abre aparte', async ({ page }) => {
    await visit(page, '/entrar?error=CUENTA_DESACTIVADA');
    const wa = page.getByRole('dialog').getByRole('link', { name: /^Escribir por WhatsApp/ });
    await expect(wa).toHaveAttribute('target', '_blank');
    await expect(wa).toHaveAccessibleName('Escribir por WhatsApp (se abre aparte)');
  });
});

test.describe('Entrar, dentro de Instagram', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 356.0.0.24.108 (iPhone16,2; iOS 18_1; es_MX)' });

  test('primero dice cómo abrirla en el navegador; si prefiere, sigue con su correo y sin Google', async ({ page }) => {
    await visit(page, '/entrar');
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('heading', { name: 'Ábrela en tu navegador.' })).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Copiar la dirección' })).toBeVisible();
    await hoja.getByRole('button', { name: 'Prefiero seguir aquí con mi correo' }).click();
    await expect(hoja.getByLabel('Tu correo')).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Continuar con Google' })).toHaveCount(0);
    await expect(hoja.getByRole('button', { name: 'Enviarme un código' })).toBeVisible();
  });
});

test.describe('Entrar, sin internet', () => {
  test('sin internet al pedir el código: el botón queda marcado y el aviso va abajo', async ({ page, context }) => {
    await visit(page, '/entrar');
    const hoja = page.getByRole('dialog');
    await hoja.getByLabel('Tu correo').fill(correoDe(page, 'sin-red'));
    await context.setOffline(true);
    try {
      await hoja.getByRole('button', { name: 'Enviarme un código' }).click();
      await expect(hoja.getByText('Parece que no hay internet. Revisa tu conexión y vuelve a intentar.')).toBeVisible();
      await expect(hoja.getByRole('button', { name: 'Enviarme un código' })).toHaveAccessibleDescription('Parece que no hay internet. Revisa tu conexión y vuelve a intentar.');
      // H15: 16 px entre el botón y su aviso. Debajo no hay botón.
      expect(await aireDelError(hoja.getByRole('alert').filter({ hasText: 'Parece que no hay internet.' }))).toEqual({ arriba: 16, abajo: null });
    } finally {
      await context.setOffline(false);
    }
  });
});

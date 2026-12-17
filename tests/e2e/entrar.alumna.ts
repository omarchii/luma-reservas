import { expect, test, type Locator, type Page } from '@playwright/test';
import { CODIGO, PANEL_URL, PUERTO, aireDelErrorDeLaLiga, aireEntre, casillaTerminos, correoDe, cuentaNueva, esComputadora, escribirCodigo, llenarDatos, pedirCodigo, ready, revisarAccesibilidad, terminarConocete, vecinasDelCarrusel, visit } from './alumna-helpers';

/**
 * La hoja del celular (D-64): pegada abajo, con 20 px a los lados (E19) y sin pasar de 85 % del alto de la pantalla (717
 * de 844), y lo que trae no rueda por dentro.
 */
async function hojaDeCelular(page: Page, hoja: Locator) {
  await expect(hoja).toHaveCSS('translate', 'none');
  const alto = page.viewportSize()!.height;
  const caja = (await hoja.boundingBox())!;
  expect(caja.height).toBeLessThanOrEqual(alto * 0.85 + 0.5);
  expect(caja.y + caja.height).toBeCloseTo(alto, 0);
  expect(await hoja.evaluate((h) => h.scrollHeight - h.clientHeight)).toBeLessThanOrEqual(1);
  await expect(hoja).toHaveCSS('padding-left', '20px');
  await expect(hoja).toHaveCSS('padding-right', '20px');
}

/** Un renglón de apoyo a todo el ancho de la hoja (de orilla a orilla de su relleno) y en uno solo. */
async function enUnRenglonAloAncho(hoja: Locator, renglon: Locator) {
  // La hoja ya quieta (acaba de cambiar de paso).
  await expect(hoja).toHaveCSS('translate', 'none');
  const medida = async () => {
    const [h, r] = [(await hoja.boundingBox())!, (await renglon.boundingBox())!];
    return [Math.round(r.x - h.x), Math.round(h.x + h.width - r.x - r.width)];
  };
  await expect.poll(medida).toEqual([20, 20]);
  const r = (await renglon.boundingBox())!;
  const alto = await renglon.evaluate((e) => parseFloat(getComputedStyle(e).lineHeight));
  expect(r.height).toBeLessThanOrEqual(alto + 1);
}

/**
 * Detiene el reloj de la página con «Escribe tu código» abierta y devuelve `hasta(n)`, que lo avanza de a un segundo
 * hasta que «Reenviar en 0:…» dice `n`: cada segundo lo agenda el anterior al pintarse, así que un salto de 15 s solo
 * correría uno, y uno de 1 s corre uno como mucho. Pide `page.clock.install()` antes de abrir la página.
 */
async function relojDelCodigo(page: Page, hoja: Locator) {
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 500);
  const reloj = hoja.getByText(/^Reenviar en 0:\d\d$/);
  const quedan = async () => Number((await reloj.textContent())!.slice(-2));
  return (segundos: number) =>
    expect
      .poll(
        async () => {
          const texto = await reloj.textContent();
          if (Number(texto!.slice(-2)) > segundos) {
            await page.clock.runFor(1_000);
            // Que se pinte antes de volver a mirar; si el segundo aún no estaba agendado, la vuelta siguiente avanza otro.
            await expect(reloj).not.toHaveText(texto!, { timeout: 1_000 }).catch(() => {});
          }
          return quedan();
        },
        { timeout: 30_000, intervals: [50] },
      )
      .toBe(segundos);
}

/** Pegar de verdad, con el portapapeles: un `execCommand` no avisa antes (`beforeinput`), como sí lo hace ella. */
const permitirPegar = (page: Page) => page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
async function pegar(page: Page, texto: string) {
  await page.evaluate((t) => navigator.clipboard.writeText(t), texto);
  await page.keyboard.press('ControlOrMeta+V');
}

test.describe('Entrar', () => {
  test('sin cuenta se ve el horario, y Entrar va encima', async ({ page }) => {
    await visit(page, '/');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await revisarAccesibilidad(page, undefined, vecinasDelCarrusel(page));

    await page.getByRole('link', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/entrar$/);
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('heading', { name: 'Qué gusto verte.' })).toBeVisible();
    // El renglón corto en todos los anchos (`e-hoj-ent-390`, `h-tab-ent-768` y `h-ent-1280` de la 4c); el largo ya no existe.
    const celular = !esComputadora(page);
    // Sin renglón de apoyo (`j-ent-*`): el título solo, y abajo el renglón con «Entrar» y Google.
    await expect(hoja.getByText('Entra o crea tu cuenta con tu correo.')).toHaveCount(0);
    await expect(hoja.getByText('Con tu correo entras a tu cuenta o creas una nueva.')).toHaveCount(0);
    await expect(hoja.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible();
    if (celular) await hojaDeCelular(page, hoja);
    await expect(hoja.getByRole('button', { name: 'Entrar con Google' })).toBeVisible();
    // Los Términos se aceptan con la casilla de Tus datos (D-62): por aquí también entra quien ya tiene cuenta.
    await expect(hoja.getByText(/aceptas/)).toHaveCount(0);
    await expect(hoja.getByRole('link')).toHaveCount(0);
    await revisarAccesibilidad(page, undefined, vecinasDelCarrusel(page));

    await hoja.getByRole('button', { name: 'Cerrar' }).click();
    await expect(page).toHaveURL(new RegExp(`${PUERTO}/$`));
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  // D-54 y `ghent` de la 4c («con error, el error va solo»): con el correo incompleto o sin internet, el renglón de apoyo se
  // va en todos los anchos; el error toma su lugar.
  test('con un error, el renglón de apoyo se va y el error va solo', async ({ page, context }) => {
    const apoyo = /^(Entra o crea tu cuenta con tu correo\.|Con tu correo entras a tu cuenta o creas una nueva\.)$/;
    const anchos = esComputadora(page) ? [null] : [[390, 844], [360, 800], [768, 1024]];
    for (const tam of anchos) {
      if (tam) await page.setViewportSize({ width: tam[0], height: tam[1] });
      await visit(page, '/entrar');
      const hoja = page.getByRole('dialog');
      await expect(hoja.getByText(apoyo)).toHaveCount(0);
      await hoja.getByLabel('Tu correo').fill('falta@algo');
      await hoja.getByRole('button', { name: /Entra con un código$/ }).click();
      await expect(hoja.getByText('A ese correo le falta algo. ¿Lo revisas?')).toBeVisible();
      await expect(hoja.getByText(apoyo)).toHaveCount(0);
      await hoja.getByLabel('Tu correo').fill(correoDe(page, 'solo'));
      await context.setOffline(true);
      try {
        await hoja.getByRole('button', { name: /Entra con un código$/ }).click();
        await expect(hoja.getByRole('alert').filter({ hasText: 'Parece que no hay internet.' })).toBeVisible();
        await expect(hoja.getByText(apoyo)).toHaveCount(0);
      } finally {
        await context.setOffline(false);
      }
    }
  });

  // Un solo renglón de apoyo en todos los anchos (`e-hoj-cod-390`, `h-tab-cod-768` y `h-cod-1280` de la 4c): a quién se
  // mandó; lo de Spam sale a los 15 segundos o al pedir otro código, en ese mismo renglón. En celular, a todo el ancho y
  // en uno.
  test('«Escribe tu código» dice dónde buscarlo al pedir otro, en el mismo renglón', async ({ page }) => {
    await visit(page, '/entrar');
    const correo = correoDe(page, 'spam');
    await pedirCodigo(page, correo);
    const hoja = page.getByRole('dialog');
    const renglon = hoja.getByText(`Lo mandamos a ${correo}.`);
    await expect(renglon).toBeVisible();
    await expect(page.getByText('¿No te llega? Búscalo en Spam o en Promociones.')).toHaveCount(0);
    if (!esComputadora(page)) {
      await enUnRenglonAloAncho(hoja, renglon);
      await hojaDeCelular(page, hoja);
    }
    await hoja.getByRole('button', { name: 'Enviarme otro código' }).click({ timeout: 35_000 });
    const otro = hoja.getByText('Te mandamos otro. Búscalo en Spam.');
    await expect(otro).toBeVisible();
    await expect(renglon).toHaveCount(0);
    if (!esComputadora(page)) await enUnRenglonAloAncho(hoja, otro);
    // Lo dice ese renglón: abajo no se repite, solo lo oye el lector de pantalla.
    await expect(hoja.getByRole('status').filter({ hasText: 'Te mandamos un código nuevo.' })).toHaveClass(/(^| )sr-only( |$)/);
  });

  // Primera crítica, C1 (`l-cod`): a los 15 s el renglón cambia a Spam en su lugar; la hoja no cambia de alto y el reloj sigue.
  test('«Escribe tu código»: a los 15 segundos dice que lo busque en Spam, en el mismo renglón y sin cambiar el alto', async ({ page }) => {
    await page.clock.install();
    await visit(page, '/entrar');
    const correo = correoDe(page, 'spam-15');
    await pedirCodigo(page, correo);
    const hoja = page.getByRole('dialog');
    await expect(hoja).toHaveCSS('translate', 'none');
    const hasta = await relojDelCodigo(page, hoja);
    const alto = async () => Math.round((await hoja.boundingBox())!.height);
    const antes = await alto();
    await hasta(16);
    await expect(hoja.getByText('¿No llega? Búscalo en Spam.')).toHaveCount(0);
    await hasta(15);
    const spam = hoja.getByText('¿No llega? Búscalo en Spam.');
    await expect(spam).toBeVisible();
    await expect(hoja.getByRole('status').filter({ hasText: '¿No llega? Búscalo en Spam.' })).toHaveCount(1);
    await expect(hoja.getByText(correo, { exact: false })).toHaveCount(0);
    await expect(hoja.getByText('Reenviar en 0:15')).toBeVisible();
    expect(await alto()).toBe(antes);
    if (!esComputadora(page)) await enUnRenglonAloAncho(hoja, spam);
  });

  // Lo de Spam espera si ya está escribiendo el código (2026-12-16): con un número en las casillas, a los 15 s sigue el
  // correo; si lo borra todo, sale, y ya no regresa al correo aunque vuelva a escribir.
  test('«Escribe tu código»: si ya escribió un número antes de los 15 segundos, lo de Spam espera', async ({ page }) => {
    await page.clock.install();
    await visit(page, '/entrar');
    const correo = correoDe(page, 'spam-espera');
    await pedirCodigo(page, correo);
    const hoja = page.getByRole('dialog');
    await expect(hoja).toHaveCSS('translate', 'none');
    const hasta = await relojDelCodigo(page, hoja);
    await hasta(20);
    const cuadro = page.getByLabel('Tu código de 6 números');
    await cuadro.fill('1');
    await hasta(12);
    await expect(hoja.getByText('¿No llega? Búscalo en Spam.')).toHaveCount(0);
    // El renglón del correo, con la frase o solo el correo (`CorreoMandado`): en la ventana de computadora, con la letra de
    // Linux, «Lo mandamos a spam-espera-compu@prueba.mx.» no cabe y queda solo el correo (la prueba del correo largo lo mide).
    const mandado = hoja.locator('[data-correo-mandado]');
    await expect(mandado).toBeVisible();
    await expect(mandado).toContainText(correo);
    await cuadro.fill('');
    await expect(hoja.getByText('¿No llega? Búscalo en Spam.')).toBeVisible();
    await cuadro.fill('1');
    await expect(hoja.getByText('¿No llega? Búscalo en Spam.')).toBeVisible();
    await expect(hoja.getByText(correo, { exact: false })).toHaveCount(0);
  });

  // Una vez que lo de Spam salió, se queda (2026-12-16): si luego escribe, el renglón no regresa al correo.
  test('«Escribe tu código»: si lo de Spam ya salió y luego escribe, se queda', async ({ page }) => {
    await page.clock.install();
    await visit(page, '/entrar');
    const correo = correoDe(page, 'spam-queda');
    await pedirCodigo(page, correo);
    const hoja = page.getByRole('dialog');
    await expect(hoja).toHaveCSS('translate', 'none');
    const hasta = await relojDelCodigo(page, hoja);
    await hasta(15);
    const spam = hoja.getByText('¿No llega? Búscalo en Spam.');
    await expect(spam).toBeVisible();
    const cuadro = page.getByLabel('Tu código de 6 números');
    await cuadro.fill('12');
    await hasta(12);
    await expect(spam).toBeVisible();
    await expect(hoja.getByText(correo, { exact: false })).toHaveCount(0);
    await cuadro.fill('');
    await expect(spam).toBeVisible();
  });

  // `h-360-cod-*` de la 4c: si «Lo mandamos a <correo>.» no cabe en un renglón, queda solo el correo, entero; si ni así
  // cabe, se corta al final con «…». Se mide con la letra que pinta el navegador (en Linux sale más ancha): la prueba
  // también mide, no da por hecho cuál le toca a cada correo.
  test('«Lo mandamos a…» con un correo largo: solo el correo si no cabe la frase, y cortado con «…» si ni así cabe', async ({ page }) => {
    const suf = esComputadora(page) ? 'compu' : 'cel';
    for (const correo of [correoDe(page, 'c'), `cuenta-larga-0123-${suf}@prueba.mx`, `${suf}@una-empresa-con-un-dominio-muy-pero-muy-larguisimo-de-verdad.com.mx`]) {
      await visit(page, '/entrar');
      await pedirCodigo(page, correo);
      const hoja = page.getByRole('dialog');
      const pieza = hoja.locator('[data-correo-mandado]');
      await expect(pieza).toBeVisible();
      const m = await pieza.evaluate((el, c) => {
        const medir = (t: string) => {
          const s = document.createElement('span');
          s.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap';
          s.textContent = t;
          el.appendChild(s);
          const w = s.getBoundingClientRect().width;
          s.remove();
          return w;
        };
        return { texto: el.textContent, ancho: el.getBoundingClientRect().width, frase: medir(`Lo mandamos a ${c}.`), alto: el.getBoundingClientRect().height, corte: getComputedStyle(el).textOverflow, renglon: parseFloat(getComputedStyle(el).lineHeight) };
      }, correo);
      expect(m.alto, correo).toBeLessThanOrEqual(m.renglon + 1);
      if (m.frase <= m.ancho + 0.5) expect(m.texto, correo).toBe(`Lo mandamos a ${correo}.`);
      else expect(m.texto, correo).toBe(correo);
      expect(m.corte).toBe('ellipsis');
    }
  });

  test('cuenta nueva: código, Tus datos y Conócete, de punta a punta', async ({ page }) => {
    const correo = correoDe(page, 'nueva');
    await visit(page, '/entrar');
    await pedirCodigo(page, correo);
    await expect(page.getByText(`Lo mandamos a ${correo}.`)).toBeVisible();
    await revisarAccesibilidad(page, undefined, vecinasDelCarrusel(page));

    await escribirCodigo(page);
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
    await expect(hoja.getByText('Paso 1 de 2 · Tus datos')).toBeVisible();
    // Ella ya tiene cuenta: detrás de la hoja el horario no trae «Entrar» (aunque quede oculto para el lector de pantalla).
    await expect(page.getByRole('link', { name: 'Entrar', exact: true, includeHidden: true })).toHaveCount(0);
    await revisarAccesibilidad(page, undefined, vecinasDelCarrusel(page));

    // Sin sus datos no pasa, y dice qué falta junto al campo.
    await hoja.getByRole('button', { name: 'Continuar' }).click();
    await expect(hoja.getByText('Escribe tu nombre.')).toBeVisible();
    await llenarDatos(hoja);

    // Conócete en una sola página (primera crítica, PC5; `l-con`): «Tu salud», con las dos preguntas y el permiso. El contacto
    // de emergencia ya no se pide aquí: vive en Mis datos.
    await expect(hoja.getByText('Paso 2 de 2 · Tu salud')).toBeVisible();
    // Sin ✕ y sin «Ahora no, se lo digo a mi coach»: lo de salud no se salta (decidido por el usuario el 2026-12-11).
    await expect(hoja.getByRole('button', { name: 'Cerrar' })).toHaveCount(0);
    await expect(hoja.getByRole('button', { name: /^Ahora no/ })).toHaveCount(0);
    await expect(hoja.getByLabel('Su nombre')).toHaveCount(0);
    // El permiso lleva su liga al Aviso de privacidad (G9, como `a-con-*` de la 3e): abre la página suelta en otra pestaña,
    // que sale también con la primera vez a medias (D-62), sin marcar la casilla.
    const privacidad = hoja.getByRole('link', { name: 'Aviso de privacidad (se abre en otra pestaña)' });
    await expect(privacidad).toHaveAttribute('href', '/cuenta/politicas?ver=privacidad');
    await expect(privacidad).toHaveCSS('text-decoration-line', 'none');
    await revisarAccesibilidad(page, undefined, vecinasDelCarrusel(page));
    const lesion = hoja.getByRole('group', { name: '¿Tienes alguna lesión o molestia?' });
    await lesion.getByRole('button', { name: 'Sí' }).click();
    await expect(lesion.getByRole('button', { name: 'Sí' })).toHaveAttribute('aria-pressed', 'true');
    await hoja.getByLabel('Cuéntanos cuál').fill('Rodilla derecha operada en 2024');
    await hoja.getByRole('group', { name: '¿Estás embarazada?' }).getByRole('button', { name: 'No' }).click();

    // Sin la casilla no sigue, y lo dice junto a ella.
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    const sinPermiso = hoja.getByRole('alert').filter({ hasText: 'Marca la casilla para guardar lo de tu salud.' });
    await expect(sinPermiso).toBeVisible();
    await expect(hoja.getByText('Paso 2 de 2 · Tu salud')).toBeVisible();
    const casilla = hoja.getByRole('checkbox', { name: /Acepto que LÜMA guarde/ });
    await expect(casilla).toHaveAccessibleDescription('Marca la casilla para guardar lo de tu salud.');
    // El aviso de la casilla va a 10 px de su renglón, no a los 16 de I15 (`h-con-*` de la 4c: `.pv-q{gap:10px}`, sin
    // margen; Tu salud de la cuenta sigue con 16). El renglón es el padre de la casilla, que está oculta a la vista.
    const renglon = casilla.locator('..');
    expect(await aireEntre(renglon, sinPermiso)).toBe(10);
    // C2 de la comparación del 2f: el renglón de la casilla mide 44 px como mínimo (`.casilla{min-height:44px}`).
    expect(Math.round((await renglon.boundingBox())!.height)).toBeGreaterThanOrEqual(44);
    // Con «Sí» en la lesión y el error, la hoja del celular sigue sin pasar de 85 % (620 de 717 en el dibujo).
    if (!esComputadora(page)) await hojaDeCelular(page, hoja);
    await hoja.getByText(/Acepto que LÜMA guarde estos datos para cuidarme/).click({ position: { x: 4, y: 4 } });
    await expect(casilla).toBeChecked();
    await expect(sinPermiso).toHaveCount(0);
    await hoja.getByRole('button', { name: 'Guardar' }).click();

    // En celular el título es el día («Hoy, lunes 30»); en computadora, «Horario» (plan del 2c, lectura 19).
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${PUERTO}/$`));
    // Ya terminó la primera vez: Entrar no se le vuelve a enseñar.
    await page.goto('/entrar');
    await expect(page).toHaveURL(new RegExp(`${PUERTO}/$`));
  });

  // Primera crítica, PC4 (`l-err`): al tocar «Continuar» se marca todo lo que falta, cada aviso bajo lo suyo.
  test('Tus datos: todo lo que falta se marca a la vez, cada aviso bajo lo suyo, y nada queda bajo el botón', async ({ page }) => {
    const hoja = await cuentaNueva(page, 'errores-juntos');
    await hoja.getByLabel('Nombre', { exact: true }).fill('');
    await hoja.getByLabel('Apellido').fill('');
    await hoja.getByRole('button', { name: 'Continuar' }).click();
    for (const t of ['Escribe tu nombre.', 'Escribe tu apellido.', 'Escribe tu celular.', 'Escribe tu fecha de nacimiento.', 'Marca la casilla para crear tu cuenta.']) {
      await expect(hoja.getByText(t, { exact: true })).toBeVisible();
    }
    await expect(hoja.getByLabel('Nombre', { exact: true })).toBeFocused();
    // Ningún aviso bajo el botón.
    const boton = (await hoja.getByRole('button', { name: 'Continuar' }).boundingBox())!;
    for (const aviso of await hoja.getByRole('alert').all()) expect((await aviso.boundingBox())!.y).toBeLessThan(boton.y);
    // Cada aviso se va al cambiar lo suyo; los demás se quedan.
    await hoja.getByLabel('Nombre', { exact: true }).fill('Sofía');
    await expect(hoja.getByText('Escribe tu nombre.', { exact: true })).toHaveCount(0);
    await expect(hoja.getByText('Escribe tu apellido.', { exact: true })).toBeVisible();
    // El caso del usuario: solo falta el día y la casilla; solo esos dos se marcan.
    await hoja.getByLabel('Apellido').fill('Martínez');
    await hoja.getByLabel('Celular', { exact: true }).fill('9982145530');
    await hoja.getByLabel('Mes', { exact: true }).fill('3');
    await hoja.getByLabel('Año', { exact: true }).fill('1994');
    await hoja.getByRole('button', { name: 'Continuar' }).click();
    await expect(hoja.getByText('Falta el día.')).toBeVisible();
    await expect(hoja.getByText('Marca la casilla para crear tu cuenta.')).toBeVisible();
    await expect(hoja.getByRole('alert')).toHaveCount(2);
    await expect(hoja.getByLabel('Día', { exact: true })).toHaveAttribute('aria-invalid', 'true');
    await expect(hoja.getByLabel('Mes', { exact: true })).not.toHaveAttribute('aria-invalid', 'true');
    await expect(hoja.getByLabel('Día', { exact: true })).toBeFocused();
  });

  // Con todo vacío los espacios van apretados (`gl-err-todo`) y a 360 la liga del correo sale; eso se decide al tocar
  // «Continuar» y no al escribir: al corregir lo primero nada brinca hasta el siguiente «Continuar» (usuario, 2026-12-16).
  test('a 360, con todo vacío: al corregir un campo los espacios siguen apretados y la liga no vuelve hasta «Continuar»', async ({ page }) => {
    test.skip(esComputadora(page), 'La hoja del celular');
    await page.setViewportSize({ width: 360, height: 800 });
    const hoja = await cuentaNueva(page, 'todo-vacio-360');
    const form = hoja.locator('form#datos');
    const liga = hoja.getByRole('button', { name: 'Usar otro correo' });
    await expect(liga).toBeVisible();
    await hoja.getByLabel('Nombre', { exact: true }).fill('');
    await hoja.getByLabel('Apellido').fill('');
    await hoja.getByRole('button', { name: 'Continuar' }).click();
    await expect(form).toHaveAttribute('data-errores-todo', '');
    await expect(liga).toBeHidden();
    const gap = await form.evaluate((f) => getComputedStyle(f).rowGap);
    expect(gap).toBe('8px');
    // Corrige el nombre: su aviso se va, pero el aire y la liga siguen igual.
    await hoja.getByLabel('Nombre', { exact: true }).fill('Sofía');
    await expect(hoja.getByText('Escribe tu nombre.', { exact: true })).toHaveCount(0);
    await expect(form).toHaveAttribute('data-errores-todo', '');
    expect(await form.evaluate((f) => getComputedStyle(f).rowGap)).toBe(gap);
    await expect(liga).toBeHidden();
    // En el siguiente «Continuar» ya no está todo vacío: el aire vuelve y la liga también.
    await hoja.getByRole('button', { name: 'Continuar' }).click();
    await expect(form).not.toHaveAttribute('data-errores-todo');
    await expect(liga).toBeVisible();
  });

  // D-62: la cuenta se crea solo con la casilla de Términos marcada por ella.
  test('la casilla de Términos: sin marcarla no pasa, sus ligas abren cada texto sin marcarla, y se marca con el teclado', async ({ page }) => {
    const hoja = await cuentaNueva(page, 'casilla');
    const casilla = casillaTerminos(hoja);
    // Nunca viene marcada, y el lector dice que es obligatoria.
    await expect(casilla).not.toBeChecked();
    await expect(casilla).toHaveAttribute('aria-required', 'true');
    await hoja.getByLabel('Nombre', { exact: true }).fill('Renata');
    await hoja.getByLabel('Apellido').fill('Solís');
    await hoja.getByLabel('Celular', { exact: true }).fill('9981115530');
    await hoja.getByLabel('Día').fill('14');
    await hoja.getByLabel('Mes', { exact: true }).fill('3');
    await hoja.getByLabel('Año').fill('1995');

    const continuar = hoja.getByRole('button', { name: 'Continuar' });
    const renglon = casilla.locator('..');
    expect(Math.round((await renglon.boundingBox())!.height)).toBe(44);
    expect(await aireEntre(renglon, continuar)).toBe(8);
    // El correo con el que entró, a 8 del botón, como en el dibujo.
    expect(await aireEntre(continuar, hoja.getByRole('button', { name: 'Usar otro correo' }).locator('..'))).toBe(8);
    await continuar.click();
    // Lo dice la pantalla, sin ir al servidor (PC4, `l-err`): con lo demás lleno, solo el aviso de la casilla.
    const aviso = hoja.getByRole('alert').filter({ hasText: 'Marca la casilla para crear tu cuenta.' });
    await expect(aviso).toBeVisible();
    await expect(hoja.getByRole('alert')).toHaveCount(1);
    await expect(hoja.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
    // Ligado a la casilla, que se queda con el foco; a 8 px de su renglón y a 16 del botón.
    await expect(casilla).toBeFocused();
    await expect(casilla).toHaveAttribute('aria-invalid', 'true');
    await expect(casilla).toHaveAccessibleDescription('Marca la casilla para crear tu cuenta.');
    // El aviso entra bajando 4 px (`gl-baja`, .22 s): se mide ya quieto.
    await aviso.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    expect(await aireEntre(renglon, aviso)).toBe(8);
    expect(await aireEntre(aviso, continuar)).toBe(16);
    await revisarAccesibilidad(page, undefined, vecinasDelCarrusel(page));

    // Las ligas: cada una abre su texto en otra pestaña, aunque la primera vez siga a medias, y no marcan la casilla.
    for (const [liga, titulo, ruta] of [
      ['Términos', 'Términos y condiciones', /\/cuenta\/politicas$/],
      ['Aviso de privacidad', 'Aviso de privacidad', /\/cuenta\/politicas\?ver=privacidad$/],
    ] as const) {
      const l = hoja.getByRole('link', { name: liga });
      await expect(l).toHaveAccessibleName(`${liga} (se abre en otra pestaña)`);
      // La liga dentro de una frase (D-61): en 600 y sin línea, del tamaño de la frase.
      await expect(l).toHaveCSS('font-weight', '600');
      await expect(l).toHaveCSS('text-decoration-line', 'none');
      await expect(l).toHaveCSS('font-size', '14px');
      const [texto] = await Promise.all([page.context().waitForEvent('page'), l.click()]);
      await texto.waitForLoadState();
      await expect(texto).toHaveURL(ruta);
      await expect(texto.getByRole('heading', { level: 1, name: titulo })).toBeVisible();
      // Ya entró: no le ofrece «Entrar».
      await expect(texto.getByRole('link', { name: 'Entrar', exact: true })).toHaveCount(0);
      await texto.close();
      await expect(casilla).not.toBeChecked();
    }
    await expect(aviso).toBeVisible();

    // Con el teclado: la barra espaciadora la marca y el aviso se va; desmarcarla y marcarla tocando su texto.
    await casilla.focus();
    await page.keyboard.press('Space');
    await expect(casilla).toBeChecked();
    await expect(aviso).toHaveCount(0);
    await expect(casilla).not.toHaveAttribute('aria-invalid');
    await page.keyboard.press('Space');
    await expect(casilla).not.toBeChecked();
    await hoja.getByText(/^Acepto los/).click({ position: { x: 4, y: 8 } });
    await expect(casilla).toBeChecked();
    // Tab va de la casilla a sus dos ligas y al botón.
    await casilla.focus();
    await page.keyboard.press('Tab');
    await expect(hoja.getByRole('link', { name: /^Términos/ })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(hoja.getByRole('link', { name: /^Aviso de privacidad/ })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(continuar).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(hoja.getByRole('heading', { name: 'Cuéntale a tu coach cómo llegas.' })).toBeVisible();
  });

  // Abre «Términos» desde la casilla, termina su cuenta en la primera pestaña y sigue leyendo en la segunda.
  test('los Términos que abrió desde la casilla salen con su menú si mientras terminó su cuenta', async ({ page }) => {
    const hoja = await cuentaNueva(page, 'terminos-otra-pestana');
    const [texto] = await Promise.all([page.context().waitForEvent('page'), hoja.getByRole('link', { name: /^Términos/ }).click()]);
    await ready(texto);
    const armazon = esComputadora(page) ? texto.getByRole('complementary', { name: 'Menú' }) : texto.getByRole('navigation', { name: 'Secciones' });
    await expect(texto.getByRole('heading', { level: 1, name: 'Términos y condiciones' })).toBeVisible();
    await expect(armazon).toHaveCount(0);

    await llenarDatos(hoja);
    await terminarConocete(hoja);

    await texto.getByRole('navigation', { name: 'Términos y privacidad' }).getByRole('link', { name: 'Privacidad' }).click();
    await expect(texto.getByRole('heading', { level: 1, name: 'Aviso de privacidad' })).toBeVisible();
    await expect(armazon).toBeVisible();
    await texto.close();
  });

  test('Conócete no se salta: sin contestar lesión y embarazo no sigue', async ({ page }) => {
    const hoja = await cuentaNueva(page, 'sin-saltar');
    await llenarDatos(hoja);
    // «no va a estar el ahora no, siempre tiene que responder» (usuario, 2026-12-11).
    await expect(hoja.getByRole('button', { name: /^Ahora no/ })).toHaveCount(0);
    const lesion = hoja.getByRole('group', { name: '¿Tienes alguna lesión o molestia?' });
    const embarazo = hoja.getByRole('group', { name: '¿Estás embarazada?' });
    // Sin contestar nada: no sigue, y cada aviso sale junto a lo suyo (`h-con-*` de la 4c, «junto a cada pregunta»): «Elige
    // No o Sí.» bajo cada pregunta, con «No» y «Sí» en tierra, y el de la casilla. El foco va a lo primero que falta.
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(lesion.getByRole('button', { name: 'No' })).toBeFocused();
    await expect(hoja.getByText('Paso 2 de 2 · Tu salud')).toBeVisible();
    const elige = hoja.getByRole('alert').filter({ hasText: /^Elige No o Sí\.$/ });
    const sinPermiso = hoja.getByRole('alert').filter({ hasText: 'Marca la casilla para guardar lo de tu salud.' });
    await expect(elige).toHaveCount(2);
    await expect(sinPermiso).toBeVisible();
    await expect(lesion).toHaveAccessibleDescription('Elige No o Sí.');
    await expect(embarazo).toHaveAccessibleDescription('Elige No o Sí.');
    for (const b of await lesion.getByRole('button').all()) {
      await expect.poll(() => b.evaluate((x) => getComputedStyle(x).borderTopColor)).toBe('rgb(156, 84, 73)');
      expect(await b.evaluate((x) => getComputedStyle(x).boxShadow)).toContain('rgb(156, 84, 73) 0px 0px 0px 1px');
    }
    // El aviso, a 8 px del renglón de su pregunta, en 14 px y peso 500, sin fondo.
    const renglonLesion = lesion.locator('..');
    expect(await aireEntre(renglonLesion, elige.first())).toBe(8);
    expect(await elige.first().evaluate((x) => [getComputedStyle(x).fontSize, getComputedStyle(x).fontWeight, getComputedStyle(x).backgroundColor])).toEqual(['14px', '500', 'rgba(0, 0, 0, 0)']);
    // El de la casilla, a 10 px de su renglón (`h-con-*`: `.pv-q{gap:10px}`, sin margen), no a 16.
    expect(await aireEntre(hoja.locator('#conocete-permiso').locator('..'), sinPermiso)).toBe(10);
    if (!esComputadora(page)) await hojaDeCelular(page, hoja);
    // Cada aviso se va al contestar lo suyo, sin volver a tocar «Guardar».
    await lesion.getByRole('button', { name: 'No' }).click();
    await expect(elige).toHaveCount(1);
    await expect(lesion).not.toHaveAccessibleDescription('Elige No o Sí.');
    await expect(embarazo).toHaveAccessibleDescription('Elige No o Sí.');
    await embarazo.getByRole('button', { name: 'No' }).click();
    await expect(elige).toHaveCount(0);
    await expect(sinPermiso).toBeVisible();
    await hoja.getByText(/Acepto que LÜMA guarde estos datos para cuidarme/).click({ position: { x: 4, y: 4 } });
    await expect(sinPermiso).toHaveCount(0);
    // Ya no hay «Ahora no, se lo digo a mi coach» ni «Tu contacto»: bajo el botón no queda nada y «Guardar» termina.
    await expect(hoja.getByRole('button', { name: /^Ahora no/ })).toHaveCount(0);
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // En celular el título es el día («Hoy, lunes 30»); en computadora, «Horario» (plan del 2c, lectura 19).
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.goto('/entrar');
    await expect(page).toHaveURL(new RegExp(`${PUERTO}/$`));
    // Quedó guardado lo de su salud, con su permiso: en Mis datos, «Actualizar».
    await visit(page, '/cuenta/datos');
    await expect(page.getByRole('link', { name: 'Actualizar tu salud', exact: true })).toBeVisible();
  });

  test('si cierra a la mitad, al volver sigue en el paso donde se quedó', async ({ page }) => {
    const hoja = await cuentaNueva(page, 'mitad');
    await llenarDatos(hoja);
    await page.goto('/');
    await expect(page).toHaveURL(/\/entrar$/);
    await expect(page.getByRole('heading', { name: 'Cuéntale a tu coach cómo llegas.' })).toBeVisible();
    await expect(page.getByText('Paso 2 de 2 · Tu salud')).toBeVisible();
  });

  test('si llegó tocando una clase, Conócete la lleva a elegir su lugar', async ({ page }) => {
    const hoja = await cuentaNueva(page, 'clase', '/entrar?volver=/clase/demo');
    await llenarDatos(hoja);
    await hoja.getByRole('group', { name: '¿Tienes alguna lesión o molestia?' }).getByRole('button', { name: 'No' }).click();
    await hoja.getByRole('group', { name: '¿Estás embarazada?' }).getByRole('button', { name: 'No' }).click();
    await hoja.getByText(/Acepto que LÜMA guarde estos datos para cuidarme/).click({ position: { x: 4, y: 4 } });
    // En la misma página de Conócete, sin pasar por «Tu contacto» (primera crítica, PC5).
    await expect(hoja.getByRole('button', { name: 'Guardar y elegir mi lugar' })).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Ahora no', exact: true })).toHaveCount(0);
    await expect(hoja.getByLabel('Su nombre')).toHaveCount(0);
  });

  test('a 360 × 740, Conócete cabe sin pasar de 85 %, también con «Sí» en la lesión', async ({ page }) => {
    test.skip(esComputadora(page), 'La hoja del celular');
    await page.setViewportSize({ width: 360, height: 740 });
    const hoja = await cuentaNueva(page, 'conocete-360');
    await llenarDatos(hoja);
    await hojaDeCelular(page, hoja);
    await hoja.getByRole('group', { name: '¿Tienes alguna lesión o molestia?' }).getByRole('button', { name: 'Sí' }).click();
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(hoja.getByText('Cuéntanos cuál, en pocas palabras.')).toBeVisible();
    await hojaDeCelular(page, hoja);
    await hoja.getByLabel('Cuéntanos cuál').fill('Rodilla');
    await hoja.getByRole('group', { name: '¿Estás embarazada?' }).getByRole('button', { name: 'No' }).click();
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(hoja.getByRole('alert').filter({ hasText: 'Marca la casilla para guardar lo de tu salud.' })).toBeVisible();
    // Con «Sí», lo escrito y el error llega al tope (627 de 629 en el dibujo; aquí el permiso de Ajustes con su liga ocupa
    // tres renglones y pasa unos píxeles): la hoja se queda en 85 % y lo que sobra rueda por dentro.
    expect((await hoja.boundingBox())!.height).toBeLessThanOrEqual(740 * 0.85 + 0.5);
  });

  // Revisión de las tandas 4 y 5 de la 4c, punto 4: con la hoja de Conócete en su tope y rodada hasta «Guardar», el foco
  // sube a lo primero que falta. Lo enfocado se ve entero, bajo la cabeza fija (no debajo de ella: el navegador no la
  // cuenta). A 360 × 740 y a 360 × 640 la hoja todavía cabe con sus avisos; a 360 × 560 (un celular de 640 con la barra
  // del navegador) ya rueda.
  test('a 360 × 560, con la hoja rodada: el foco sube a lo primero que falta y no queda bajo la cabeza fija', async ({ page }) => {
    test.skip(esComputadora(page), 'La hoja del celular');
    await page.setViewportSize({ width: 360, height: 560 });
    const hoja = await cuentaNueva(page, 'conocete-foco');
    await llenarDatos(hoja);
    await hoja.getByRole('group', { name: '¿Tienes alguna lesión o molestia?' }).getByRole('button', { name: 'Sí' }).click();
    await hoja.evaluate((h) => h.scrollTo(0, h.scrollHeight));
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    // Tres avisos: «Cuéntanos cuál», el embarazo y la casilla; el foco va a «Cuéntanos cuál».
    await expect(hoja.getByRole('alert').filter({ hasText: 'Marca la casilla para guardar lo de tu salud.' })).toBeVisible();
    await expect(hoja.getByText('Cuéntanos cuál, en pocas palabras.')).toBeVisible();
    await expect(hoja.getByRole('alert').filter({ hasText: /^Elige No o Sí\.$/ })).toHaveCount(1);
    const cual = hoja.getByLabel('Cuéntanos cuál');
    await expect(cual).toBeFocused();
    // Otra vez desde abajo, ya con los avisos: ella baja hasta «Guardar» y lo toca.
    await hoja.evaluate((h) => h.scrollTo(0, h.scrollHeight));
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(cual).toBeFocused();
    expect(await hoja.evaluate((h) => h.scrollTop), 'la hoja rodó').toBeGreaterThan(0);
    const [c, b] = await Promise.all([hoja.locator('[data-cabeza]').boundingBox(), cual.boundingBox()]);
    expect(Math.round(b!.y - (c!.y + c!.height))).toBeGreaterThanOrEqual(0);
  });

  test('un código equivocado: las casillas se sacuden y lo dice pegado a ellas', async ({ page }) => {
    await visit(page, '/entrar');
    await pedirCodigo(page, correoDe(page, 'equivocado'));
    // Al pasar de Entrar al código se puede teclear de inmediato: la hoja no le roba el foco al campo.
    await page.keyboard.type('00');
    await expect(page.getByLabel('Tu código de 6 números')).toHaveValue('00');
    // Las llenas con borde carbón (`.cod>span.ll`); las vacías, carbón al 55 % (`.cod>span`, página 2 del acceso). La que espera
    // el número lleva el aro carbón de 2 px.
    const bordes = () =>
      page.locator('#codigo').evaluate((el) => [...el.nextElementSibling!.children].map((c) => [getComputedStyle(c).borderTopColor, /(rgb\([^)]*\)) 0px 0px 0px 2px/.exec(getComputedStyle(c).boxShadow)?.[1] ?? 'sin aro']));
    const carbon = 'rgb(44, 44, 44)';
    const suave = 'rgba(44, 44, 44, 0.55)';
    await expect.poll(bordes).toEqual([[carbon, 'sin aro'], [carbon, 'sin aro'], [suave, carbon], ...Array.from({ length: 3 }, () => [suave, 'sin aro'])]);
    await page.keyboard.type('0000');
    const error = page.getByRole('alert').filter({ hasText: 'Mmm, ese código no coincide. ¿Puedes revisarlo de nuevo?' });
    await expect(error).toBeVisible();
    // Con el error va solo el error, en todos los anchos: el renglón de apoyo se va (`e-hoj-cod-390-error` y `h-cod-1280-error`
    // de la 4c).
    await expect(page.getByRole('dialog').getByText(/^Lo mandamos a /)).toBeHidden();
    // D-60. En celular, el mensaje al centro bajo las casillas, con el ícono en el primer renglón (a 6 px). En computadora, el
    // ícono a un lado (8 px) y todos los renglones empiezan en el mismo lugar (`.cod-m`).
    const texto = await error.evaluate((p) => {
      const icono = p.querySelector('svg')!.getBoundingClientRect();
      const rango = document.createRange();
      rango.setStartAfter(p.querySelector('svg')!);
      rango.setEnd(p, p.childNodes.length);
      // Un rectángulo por renglón (el del texto y el de su `span` caen en el mismo).
      const renglones = [...rango.getClientRects()].filter((r) => r.width > 0).filter((r, i, a) => a.findIndex((q) => Math.round(q.top) === Math.round(r.top)) === i);
      const caja = p.getBoundingClientRect();
      const primero = renglones[0];
      const ultimo = renglones.at(-1)!;
      return {
        hueco: Math.round(primero.left - icono.right),
        renglones: renglones.length,
        lefts: new Set(renglones.map((r) => Math.round(r.left))).size,
        enElPrimero: icono.top >= primero.top - 2 && icono.bottom <= primero.bottom + 2,
        // Lo que se separa del centro de la caja el primer renglón (con su ícono) y el último.
        centro: [(icono.left + primero.right) / 2, renglones.length > 1 ? (ultimo.left + ultimo.right) / 2 : (icono.left + ultimo.right) / 2].map((x) => Math.abs(Math.round(x - (caja.left + caja.right) / 2)) <= 1),
      };
    });
    // `e-win-1280` (como `a-cod-1280`): en la ventana de 520 de computadora, el error en un renglón y al centro.
    if (esComputadora(page)) expect(texto).toMatchObject({ hueco: 8, lefts: 1, renglones: 1, centro: [true, true] });
    else expect(texto).toMatchObject({ hueco: 6, enElPrimero: true, centro: [true, true] });
    // La ventana de computadora mide 520 (antes 400), con el aire de siempre: 32, 36 y 28 (`e-win-1280`).
    if (esComputadora(page)) {
      const ventana = page.getByRole('dialog');
      expect(Math.round((await ventana.boundingBox())!.width)).toBe(520);
      await expect(ventana).toHaveCSS('padding', '32px 36px 28px');
    }
    // El borde de las seis, en tierra; el aro de 2 px, en tierra y solo en la primera.
    const cuadro = page.locator('#codigo');
    await expect(cuadro).toBeFocused();
    const tierra = 'rgb(156, 84, 73)';
    const aros = () => cuadro.evaluate((el) => [...el.nextElementSibling!.children].map((c) => [getComputedStyle(c).borderColor, /(rgb\([^)]*\)) 0px 0px 0px 2px/.exec(getComputedStyle(c).boxShadow)?.[1] ?? 'sin aro']));
    await expect.poll(aros).toEqual([[tierra, tierra], ...Array.from({ length: 5 }, () => [tierra, 'sin aro'])]);
    const otro = page.getByRole('button', { name: 'Enviarme otro código' });
    await expect(otro).toBeVisible();
    // Las ligas sueltas (D-61): de 14 px, peso 500, sin línea y con 44 px de alto; en computadora la línea se dibuja al
    // pasar.
    // El ratón se queda donde se pidió el código (la liga de Entrar); en el código ahí cae una de estas ligas y la línea saldría dibujada.
    await page.mouse.move(0, 0);
    for (const liga of [otro, page.getByRole('button', { name: 'Cambiar correo' })]) {
      // La línea vuelve a 0 en 0,4 s tras quitar el ratón: se espera a que termine, no se ablanda lo medido.
      if (esComputadora(page)) await expect.poll(() => liga.evaluate((b) => getComputedStyle(b.querySelector('span')!, '::after').transform)).toBe('matrix(0, 0, 0, 1, 0, 0)');
      const ve = await liga.evaluate((b) => {
        const linea = getComputedStyle(b.querySelector('span')!, '::after');
        const { fontSize, fontWeight } = getComputedStyle(b);
        return { fontSize, fontWeight, linea: linea.display === 'none' ? 'ninguna' : linea.transform, alto: b.getBoundingClientRect().height };
      });
      expect(ve).toEqual(
        esComputadora(page) ? { fontSize: '14px', fontWeight: '500', linea: 'matrix(0, 0, 0, 1, 0, 0)', alto: 44 } : { fontSize: '14px', fontWeight: '500', linea: 'ninguna', alto: 44 },
      );
    }
    // Juntas al centro, con 40 px entre ellas, también en computadora (D-60).
    const [a, b, fila] = await Promise.all([otro, page.getByRole('button', { name: 'Cambiar correo' }), otro.locator('..')].map(async (l) => (await l.boundingBox())!));
    expect(Math.round(b.x - (a.x + a.width))).toBe(40);
    expect(Math.abs((a.x + b.x + b.width) / 2 - (fila.x + fila.width / 2))).toBeLessThan(1);
    await escribirCodigo(page, CODIGO);
    await expect(page.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
  });

  // Decisión del usuario (2026-12-11): tras el error no hay que borrar los seis; lo que escriba empieza en la primera casilla.
  test('tras un código equivocado, teclear o borrar limpia las seis casillas y empieza de nuevo', async ({ page }) => {
    await visit(page, '/entrar');
    await pedirCodigo(page, correoDe(page, 'equivocado-limpia'));
    const cuadro = page.locator('#codigo');
    const error = page.getByRole('alert').filter({ hasText: 'Mmm, ese código no coincide.' });
    let envios = 0;
    page.on('request', (r) => {
      if (r.url().includes('/sign-in/email-otp')) envios += 1;
    });
    const equivocarse = async (codigo: string) => {
      await escribirCodigo(page, codigo);
      await expect(error).toBeVisible();
      await expect(cuadro).toBeFocused();
    };
    const alFinal = () => cuadro.evaluate((el: HTMLInputElement) => el.setSelectionRange(6, 6));
    await permitirPegar(page);

    await equivocarse('000000');
    expect(envios).toBe(1);
    // El mismo código equivocado, pegado otra vez: no se manda y el aviso se queda. Con los seis seleccionados, como queda
    // el campo, y con el cursor al final (las tocó).
    for (const poner of [async () => undefined, alFinal]) {
      await poner();
      await pegar(page, '000000');
      await expect(cuadro).toHaveValue('000000');
      await expect(error).toBeVisible();
      await expect(cuadro).toBeEnabled();
      expect(envios).toBe(1);
    }
    // Teclear, aunque la tocara y el cursor quedara al final: solo queda el número nuevo, y el error se va.
    await alFinal();
    await page.keyboard.type('4');
    await expect(cuadro).toHaveValue('4');
    await expect(error).toHaveCount(0);
    // Después se sigue escribiendo normal, y borrar quita uno.
    await page.keyboard.type('82');
    await page.keyboard.press('Backspace');
    await expect(cuadro).toHaveValue('48');

    // Borrar tras el error: vacías de una vez.
    await equivocarse('000001');
    await alFinal();
    await page.keyboard.press('Backspace');
    await expect(cuadro).toHaveValue('');
    await expect(error).toHaveCount(0);
    // Y tecleado uno por uno, el bueno entra.
    await page.keyboard.type(CODIGO);
    await expect(page.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
    expect(envios).toBe(3);
  });

  // El teléfono, al ofrecer el código del mensaje, cambia el campo entero sin avisar antes (sin `beforeinput`).
  test('tras un código equivocado, el código completo que pone el teléfono o que ella pega se manda solo', async ({ page }) => {
    await visit(page, '/entrar');
    await pedirCodigo(page, correoDe(page, 'equivocado-autollenado'));
    await escribirCodigo(page, '000000');
    const error = page.getByRole('alert').filter({ hasText: 'Mmm, ese código no coincide.' });
    await expect(error).toBeVisible();
    const cuadro = page.locator('#codigo');
    await expect(cuadro).toBeFocused();
    const otroEnvio = page.waitForRequest((r) => r.url().includes('/sign-in/email-otp') && r.postData()!.includes('000001'));
    await cuadro.evaluate((el: HTMLInputElement, codigo) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, codigo);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, '000001');
    await otroEnvio;
    await expect(cuadro).toHaveValue('000001');
    await expect(error).toBeVisible();
    await expect(cuadro).toBeFocused();
    // Pegado con el cursor al final, donde la tocó: queda solo el nuevo, y entra.
    await cuadro.evaluate((el: HTMLInputElement) => el.setSelectionRange(6, 6));
    await permitirPegar(page);
    await pegar(page, CODIGO);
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

  // 4c, quinta página, grupo 4 («en todos lados»): la lista ya no abre hoja; se despliega bajo el campo con su buscador arriba,
  // como en computadora, sin ✕ ni flecha, y se cierra al elegir o al tocar fuera. No pasa de lo que cabe en la pantalla.
  test('la lada: la lista se despliega bajo el campo con su buscador, en todos los anchos, y se cierra al elegir o al tocar fuera', async ({ page }) => {
    const hoja = await cuentaNueva(page, 'lada-paises');
    await hoja.getByLabel('Nombre', { exact: true }).fill('Renata');
    await hoja.getByLabel('Apellido').fill('Solís');
    await hoja.getByLabel('Celular', { exact: true }).fill('9981115530');
    await hoja.getByLabel('Día').fill('14');
    await hoja.getByLabel('Año').fill('1995');
    const titulo = hoja.getByRole('heading', { name: '¿Cómo te llamas?' });
    const buscador = page.getByRole('combobox', { name: 'Busca tu país' });

    const anchos = esComputadora(page) ? [[1440, 900], [1024, 768]] : [[390, 844], [360, 740], [768, 1024]];
    for (const [width, height] of anchos) {
      await page.setViewportSize({ width, height });
      const lada = hoja.getByRole('button', { name: /^País: México, \+52/ });
      await lada.click();
      await expect(buscador).toBeVisible();
      // La hoja no cambia de página: sigue «¿Cómo te llamas?», y la lista no trae ✕ ni flecha.
      await expect(titulo).toBeVisible();
      await expect(page.getByRole('button', { name: /^Regresar/ })).toHaveCount(0);
      const lista = page.getByRole('listbox', { name: 'Países' });
      const popup = lista.locator('xpath=ancestor::*[@role="dialog"][1]');
      await expect(popup.getByRole('button')).toHaveCount(0);
      // Bajo el campo, con el buscador arriba de la lista, y todo dentro de la pantalla.
      const [campo, b, mx, caja] = await Promise.all([lada.locator('..').boundingBox(), buscador.boundingBox(), page.getByRole('option', { name: /^México/ }).boundingBox(), popup.boundingBox()]);
      expect(caja!.y, `a ${width}`).toBeGreaterThanOrEqual(campo!.y + campo!.height);
      expect(b!.y + b!.height, `a ${width}`).toBeLessThanOrEqual(mx!.y);
      expect(caja!.x, `a ${width}`).toBeGreaterThanOrEqual(0);
      expect(caja!.x + caja!.width, `a ${width}`).toBeLessThanOrEqual(width);
      expect(caja!.y + caja!.height, `a ${width}`).toBeLessThanOrEqual(height);
      // Rueda la lista, no la página: lo de abajo se alcanza dentro de ella.
      expect(await lista.evaluate((l) => l.scrollHeight > l.clientHeight), `a ${width}`).toBe(true);
      // Tocar fuera (el título de la hoja) la cierra y deja todo como estaba.
      await titulo.click();
      await expect(buscador).toHaveCount(0);
      await expect(titulo).toBeVisible();
    }

    // Al abrir, el elegido lleva solo su fondo y la palomita (`h-pais-1280`); el contorno del renglón activo sale hasta que
    // se mueve con las flechas.
    await hoja.getByRole('button', { name: /^País: México, \+52/ }).click();
    await expect(buscador).toBeFocused();
    const contorno = (nombre: RegExp) => page.getByRole('option', { name: nombre }).evaluate((o) => getComputedStyle(o).boxShadow);
    expect(await contorno(/^México/)).not.toContain('inset');
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => contorno(/^Estados Unidos/)).toContain('inset');
    expect(await contorno(/^México/)).not.toContain('inset');
    await titulo.click();
    await expect(buscador).toHaveCount(0);

    await hoja.getByRole('button', { name: /^País: México, \+52/ }).click();
    await buscador.fill('can');
    await expect(page.getByRole('option', { name: /Canadá/ })).toBeVisible();
    await page.getByRole('option', { name: /Canadá/ }).click();
    await expect(buscador).toHaveCount(0);
    await expect(titulo).toBeVisible();
    await expect(hoja.getByRole('button', { name: /^País: Canadá, \+1/ })).toBeFocused();
    await expect(hoja.getByText('+1', { exact: true })).toBeVisible();
    await expect(hoja.getByLabel('Nombre', { exact: true })).toHaveValue('Renata');
    await expect(hoja.getByLabel('Apellido')).toHaveValue('Solís');
    await expect(hoja.getByLabel('Celular', { exact: true })).toHaveValue('998 111 5530');
    await expect(hoja.getByLabel('Día')).toHaveValue('14');
    await expect(hoja.getByLabel('Año')).toHaveValue('1995');
  });

  // Primera crítica, PC1 (`l-fec`): el mes se escribe o se escoge; lo que no cabe no entra; pasa solo al siguiente.
  test('la fecha de nacimiento: tres campos, el mes se escribe o se escoge, y lo que no cabe no entra', async ({ page }) => {
    const hoja = await cuentaNueva(page, 'fecha-tres');
    const dia = hoja.getByLabel('Día', { exact: true });
    const mes = hoja.getByLabel('Mes', { exact: true });
    const anio = hoja.getByLabel('Año', { exact: true });
    await dia.pressSequentially('32');
    await expect(dia).toHaveValue('3');
    await dia.fill('');
    await dia.pressSequentially('14');
    await expect(mes).toBeFocused();
    // «1» espera: puede ser 1, 10, 11 o 12.
    await mes.pressSequentially('1');
    await expect(hoja.getByRole('listbox', { name: 'Meses' }).getByRole('option')).toHaveText(['Enero', 'Octubre', 'Noviembre', 'Diciembre']);
    await expect(mes).toBeFocused();
    // Escoger de la lista gana a lo escrito: con «1» escrito, Octubre se queda Octubre al pasar al año.
    await hoja.getByRole('option', { name: 'Octubre' }).click();
    await expect(mes).toHaveValue('Octubre');
    await expect(anio).toBeFocused();
    await mes.fill('');
    await mes.pressSequentially('sep');
    await expect(mes).toHaveValue('Septiembre');
    await expect(anio).toBeFocused();
    // «203» no puede llegar a ser un año de 1900 a hoy: el 3 no entra.
    await anio.pressSequentially('203');
    await expect(anio).toHaveValue('20');
    // Borrar en vacío regresa al anterior; ahí el mes escogido se borra completo.
    await anio.fill('');
    await anio.press('Backspace');
    await expect(mes).toBeFocused();
    await mes.press('Backspace');
    await expect(mes).toHaveValue('');
    // La flecha abre los doce, en cuatro columnas, y escoger pasa al año.
    await hoja.getByRole('button', { name: 'Ver los meses' }).click();
    const opciones = hoja.getByRole('listbox', { name: 'Meses' }).getByRole('option');
    await expect(opciones).toHaveCount(12);
    const [ene, may] = await Promise.all([opciones.nth(0).boundingBox(), opciones.nth(4).boundingBox()]);
    expect(Math.round(may!.y)).toBeGreaterThan(Math.round(ene!.y));
    expect(Math.round(ene!.height)).toBe(44);
    await opciones.nth(3).click();
    await expect(mes).toHaveValue('Abril');
    await expect(anio).toBeFocused();
    await anio.fill('1994');
    // Con abril escogido, el 31 no entra.
    await dia.fill('31');
    await expect(dia).toHaveValue('3');
    // Con el 31 ya puesto, escoger abril dice cuántos días tiene, junto a la fecha.
    await mes.fill('');
    await dia.fill('31');
    await mes.fill('4');
    await expect(mes).toHaveValue('Abril');
    await expect(hoja.getByText('Abril tiene 30 días.')).toBeVisible();
    await expect(dia).toHaveAttribute('aria-invalid', 'true');

    // El mes con el teclado, como combobox: con la lista cerrada, la flecha abajo la abre en la primera; las flechas mueven la
    // activa (con el contorno de la lista de países), Home y End van a la primera y a la última, y Enter escoge la activa.
    await mes.fill('');
    await mes.press('ArrowDown');
    await expect(opciones).toHaveCount(12);
    await expect(mes).toHaveAttribute('aria-activedescendant', 'nacimiento-mes-1');
    await mes.press('ArrowDown');
    await mes.press('ArrowDown');
    await expect(mes).toHaveAttribute('aria-activedescendant', 'nacimiento-mes-3');
    await expect(opciones.nth(2)).toHaveCSS('box-shadow', /inset/);
    await mes.press('ArrowUp');
    await expect(mes).toHaveAttribute('aria-activedescendant', 'nacimiento-mes-2');
    await mes.press('End');
    await expect(mes).toHaveAttribute('aria-activedescendant', 'nacimiento-mes-12');
    await mes.press('Home');
    await expect(mes).toHaveAttribute('aria-activedescendant', 'nacimiento-mes-1');
    await mes.press('End');
    await mes.press('ArrowUp');
    await mes.press('Enter');
    await expect(mes).toHaveValue('Noviembre');
    await expect(anio).toBeFocused();
    // Al escribir, la activa vuelve a la primera que coincide: «ma» es Marzo; una flecha abajo, Mayo.
    await mes.fill('');
    await mes.pressSequentially('ma');
    await expect(mes).toHaveAttribute('aria-activedescendant', 'nacimiento-mes-3');
    await mes.press('ArrowDown');
    await expect(mes).toHaveAttribute('aria-activedescendant', 'nacimiento-mes-5');
    await mes.press('Enter');
    await expect(mes).toHaveValue('Mayo');

    // Tocar fuera cierra la lista, como la de países; la flecha la abre y la cierra.
    const meses = hoja.getByRole('listbox', { name: 'Meses' });
    const verMeses = hoja.getByRole('button', { name: 'Ver los meses' });
    await verMeses.click();
    await expect(opciones).toHaveCount(12);
    await expect(verMeses).toHaveAttribute('aria-expanded', 'true');
    await hoja.getByRole('heading', { name: '¿Cómo te llamas?' }).click();
    await expect(meses).toBeHidden();
    await expect(verMeses).toHaveAttribute('aria-expanded', 'false');
    await expect(mes).toHaveValue('Mayo');
    // El contorno lo lleva un solo mes (usuario, 2026-12-16): abierta con la flecha, el escogido, como el dibujo; al moverse
    // con el teclado, solo la activa, y el escogido lo pierde; si la abre el teclado, la activa cae en el escogido.
    const conContorno = () => opciones.evaluateAll((os) => os.filter((o) => getComputedStyle(o).boxShadow.includes('inset')).map((o) => o.textContent));
    await verMeses.click();
    await expect(opciones).toHaveCount(12);
    await expect.poll(conContorno).toEqual(['Mayo']);
    await mes.press('ArrowDown');
    await expect(mes).toHaveAttribute('aria-activedescendant', 'nacimiento-mes-6');
    await expect.poll(conContorno).toEqual(['Junio']);
    await verMeses.click();
    await expect(meses).toBeHidden();
    await mes.press('ArrowDown');
    await expect(mes).toHaveAttribute('aria-activedescendant', 'nacimiento-mes-5');
    await expect.poll(conContorno).toEqual(['Mayo']);
    await mes.press('Escape');
    await expect(meses).toBeHidden();
    await expect(mes).toHaveValue('Mayo');
  });

  test('cada dirección tiene su propia entrada', async ({ page }) => {
    await page.goto(`${PANEL_URL}/entrar`);
    await expect(page.locator('#password')).toBeVisible();
    await visit(page, '/entrar');
    await expect(page.getByRole('button', { name: /Entra con un código$/ })).toBeVisible();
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
    await expect(hoja.getByRole('button', { name: 'Entrar con Google' })).toHaveCount(0);
    await expect(hoja.getByRole('button', { name: /Entra con un código$/ })).toBeVisible();
  });
});

test.describe('Entrar, sin internet', () => {
  test('sin internet al pedir el código: el botón queda marcado y el aviso va abajo', async ({ page, context }) => {
    await visit(page, '/entrar');
    const hoja = page.getByRole('dialog');
    await hoja.getByLabel('Tu correo').fill(correoDe(page, 'sin-red'));
    await context.setOffline(true);
    try {
      await hoja.getByRole('button', { name: /Entra con un código$/ }).click();
      await expect(hoja.getByText('Parece que no hay internet. Revisa tu conexión y vuelve a intentar.')).toBeVisible();
      await expect(hoja.getByRole('button', { name: /Entra con un código$/ })).toHaveAccessibleDescription('Parece que no hay internet. Revisa tu conexión y vuelve a intentar.');
      // `j-lcod`: el aviso empieza donde acaba el área de toque de la liga (0) y deja 12 hasta «Entrar».
      expect(await aireDelErrorDeLaLiga(hoja, hoja.getByRole('alert').filter({ hasText: 'Parece que no hay internet.' }))).toEqual({ liga: 0, entrar: 12 });
    } finally {
      await context.setOffline(false);
    }
  });

  // No se supo si era el bueno: el mismo código, pegado otra vez sobre los seis seleccionados, se manda (y una sola vez).
  test('sin internet al mandar el código: al volver la señal, pegar el mismo entra', async ({ page, context }) => {
    await visit(page, '/entrar');
    await pedirCodigo(page, correoDe(page, 'sin-red-codigo'));
    const cuadro = page.locator('#codigo');
    let envios = 0;
    page.on('request', (r) => {
      if (r.url().includes('/sign-in/email-otp')) envios += 1;
    });
    await permitirPegar(page);
    await context.setOffline(true);
    try {
      await escribirCodigo(page);
      await expect(page.getByRole('alert').filter({ hasText: 'Parece que no hay internet.' })).toBeVisible();
    } finally {
      await context.setOffline(false);
    }
    await expect(cuadro).toBeFocused();
    await expect(cuadro).toHaveValue(CODIGO);
    expect(envios).toBe(1);
    await pegar(page, CODIGO);
    await expect(page.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
    expect(envios).toBe(2);
  });

  test('si el servidor falla al revisar el código, poner el mismo otra vez lo manda, una sola vez', async ({ page }) => {
    await visit(page, '/entrar');
    await pedirCodigo(page, correoDe(page, 'falla-codigo'));
    const cuadro = page.locator('#codigo');
    let envios = 0;
    await page.route('**/sign-in/email-otp', (r) => {
      envios += 1;
      return envios === 1 ? r.fulfill({ status: 500, contentType: 'application/json', body: '{}' }) : r.continue();
    });
    await escribirCodigo(page);
    await expect(page.getByRole('alert').filter({ hasText: 'Algo falló de nuestro lado. Intenta de nuevo en un momento.' })).toBeVisible();
    await expect(cuadro).toBeFocused();
    // El autollenado de algunos teléfonos avisa varias veces seguidas del mismo cambio.
    await cuadro.evaluate((el: HTMLInputElement) => {
      for (const tipo of ['input', 'input', 'change']) el.dispatchEvent(new Event(tipo, { bubbles: true }));
    });
    await expect(page.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
    expect(envios).toBe(2);
  });
});

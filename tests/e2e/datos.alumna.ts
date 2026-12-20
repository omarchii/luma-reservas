import { expect, test } from '@playwright/test';
import { ALUMNA, CODIGO, aireDelError, alumnaLista, avisoArriba, conTeclado, correoDe, esComputadora, iconoDelError, revisarAccesibilidad, visit } from './alumna-helpers';

test.describe('Mis datos, con Sofía', () => {
  test.use({ storageState: ALUMNA });

  test('a 360, el celular con su lada cabe en un renglón (D-60)', async ({ page }) => {
    test.skip(esComputadora(page), 'El celular chico');
    await page.setViewportSize({ width: 360, height: 740 });
    await visit(page, '/cuenta/datos');
    const numero = page.getByRole('region', { name: 'Tus datos' }).getByText('+52 998 111 5530', { exact: true });
    // Un renglón: el alto de la letra (sus cajas de texto), no más de una línea; y nada sale de la pantalla.
    expect(await numero.evaluate((el) => { const r = document.createRange(); r.selectNodeContents(el); return new Set([...r.getClientRects()].map((c) => Math.round(c.top))).size; })).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  });

  // Primera crítica, C2 (`l-tec-cum`): con el teclado, la hoja se sienta encima; se va «Mis datos»; la ✕, el campo y «Guardar»
  // se ven. Altos: 16 de la manija, 12 (8 a 360), la ✕ de 44, 12, la fecha (83; 79 a 360, con 4 entre rótulo y campo) y los 8
  // de abajo de lo que rueda (4 a 360), 12, «Guardar» (49) y 12. El dibujo da 244 y 220 a 224 con su ✕ de 40; la de la app
  // mide 44 en celular (pieza aprobada): 248 y 228.
  test('Tu cumpleaños con el teclado: la hoja encima, sin «Mis datos», con la ✕ y «Guardar» a la vista', async ({ page }) => {
    test.skip(esComputadora(page), 'el teclado es de celular');
    for (const [width, height, kb, alto] of [[390, 844, 336, 248], [360, 740, 291, 228]] as const) {
      await page.setViewportSize({ width, height });
      await visit(page, '/cuenta/datos');
      await page.getByRole('button', { name: 'Cambiar cumpleaños' }).click();
      const hoja = page.getByRole('dialog', { name: 'Tu cumpleaños' });
      // Se espera a que la hoja termine de subir (su `translate`).
      let previo = -1;
      const quieta = () =>
        expect
          .poll(async () => {
            const y = Math.round((await hoja.boundingBox())!.y);
            const igual = y === previo;
            previo = y;
            return igual;
          }, { intervals: [150] })
          .toBe(true);
      await quieta();
      await hoja.getByLabel('Año', { exact: true }).focus();
      await conTeclado(page, kb);
      await expect(hoja).toHaveAttribute('data-teclado', '');
      await expect(hoja.getByText('Mis datos', { exact: true })).toBeHidden();
      await quieta();
      const caja = (await hoja.boundingBox())!;
      expect(Math.round(caja.y + caja.height), `a ${width}`).toBe(height - kb);
      expect(Math.round(caja.height), `a ${width}`).toBe(alto);
      for (const visible of [hoja.getByRole('button', { name: 'Cerrar' }), hoja.getByLabel('Año', { exact: true }), hoja.getByRole('button', { name: 'Guardar' })]) {
        await expect(visible).toBeVisible();
        const b = (await visible.boundingBox())!;
        expect(b.y, `a ${width}`).toBeGreaterThanOrEqual(caja.y);
        expect(b.y + b.height, `a ${width}`).toBeLessThanOrEqual(caja.y + caja.height);
      }
    }
  });

  // Primera crítica, tanda 9 (`l-tec-cel`, `l-tec-pais`): «Tu celular» con el teclado. Cerrada, como Tu cumpleaños (248 y
  // 228). Al tocar la bandera, el teclado se queda y el foco pasa al buscador; la lista toma lo de en medio con alto fijo (216 y
  // 189, igual al buscar), a 12 de la ✕ y 20 de «Guardar» (8 y 12 a 360), y el número queda arriba, fuera de la vista. Al escoger,
  // la lista se cierra, el foco vuelve al número y la hoja vuelve a su alto. No se guarda.
  test('«Tu celular» con el teclado: la bandera pasa el teclado al buscador y la lista toma lo de en medio', async ({ page }) => {
    test.skip(esComputadora(page), 'el teclado es de celular');
    for (const [width, height, kb, cerrada, lista, arriba, abajo] of [[390, 844, 336, 248, 216, 12, 20], [360, 740, 291, 228, 189, 8, 12]] as const) {
      await page.setViewportSize({ width, height });
      await visit(page, '/cuenta/datos');
      await page.getByRole('button', { name: 'Cambiar celular' }).click();
      const hoja = page.getByRole('dialog', { name: 'Tu celular' });
      let previo = -1;
      const quieta = () =>
        expect
          .poll(async () => {
            const y = Math.round((await hoja.boundingBox())!.y);
            const igual = y === previo;
            previo = y;
            return igual;
          }, { intervals: [150] })
          .toBe(true);
      await quieta();
      const numero = hoja.getByLabel('Celular', { exact: true });
      await numero.focus();
      await conTeclado(page, kb);
      await expect(hoja).toHaveAttribute('data-teclado', '');
      await expect(hoja.getByText('Mis datos', { exact: true })).toBeHidden();
      await quieta();
      expect(Math.round((await hoja.boundingBox())!.height), `a ${width}`).toBe(cerrada);
      // La bandera: el foco pasa al buscador y la hoja no baja.
      await hoja.getByRole('button', { name: /^País: México, \+52/ }).click();
      const buscador = page.getByRole('combobox', { name: 'Busca tu país' });
      await expect(buscador).toBeFocused();
      await expect(hoja).toHaveAttribute('data-teclado', '');
      const tarjeta = hoja.getByRole('listbox', { name: 'Países' }).locator('xpath=../..');
      const medidas = async () => {
        const [t, x, g, n, r] = await Promise.all([tarjeta, hoja.getByRole('button', { name: 'Cerrar' }), hoja.getByRole('button', { name: 'Guardar' }), numero, hoja.locator('#dato-form')].map(async (l) => (await l.boundingBox())!));
        return { alto: Math.round(t.height), arriba: Math.round(t.y - (x.y + x.height)), abajo: Math.round(g.y - (t.y + t.height)), numeroFuera: n.y + n.height <= r.y + 0.5 };
      };
      expect(await medidas(), `a ${width}`).toEqual({ alto: lista, arriba, abajo, numeroFuera: true });
      // Al buscar no cambia de alto.
      await buscador.fill('col');
      expect((await medidas()).alto, `a ${width}`).toBe(lista);
      // Tocar fuera (el título), la bandera otra vez o Esc: la lista se cierra, el foco vuelve al número y la hoja a su alto
      // (decidido por el usuario al ver la tanda 9: el teclado se queda).
      const bandera = hoja.getByRole('button', { name: /^País: México, \+52/ });
      const seCierra = async (como: () => Promise<void>) => {
        await como();
        await expect(buscador).toHaveCount(0);
        await expect(numero).toBeFocused();
        await expect(hoja).toBeVisible();
        await quieta();
        expect(Math.round((await hoja.boundingBox())!.height), `a ${width}`).toBe(cerrada);
      };
      const cierra = async (como: () => Promise<void>) => {
        await bandera.click();
        await expect(buscador).toBeFocused();
        await seCierra(como);
      };
      await seCierra(() => hoja.getByRole('heading', { name: 'Tu celular' }).click());
      await cierra(() => bandera.click());
      await cierra(() => page.keyboard.press('Escape'));
      await bandera.click();
      await expect(buscador).toBeFocused();
      // Escoger después de buscar.
      await buscador.fill('col');
      // Escoger: se cierra, el foco al número y la hoja vuelve a su alto.
      await page.getByRole('option', { name: /^Colombia/ }).click();
      await expect(buscador).toHaveCount(0);
      await expect(numero).toBeFocused();
      await quieta();
      expect(Math.round((await hoja.boundingBox())!.height), `a ${width}`).toBe(cerrada);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
  });

  // Sexta página de la 4c, punto 1: en celular la lista de países va en su lugar dentro de «Tu celular» y la hoja crece
  // («Guardar» baja; sin «Cancelar» desde D-69 (crítica 1, 2026-12-15): las medidas de la lista son de antes, por confirmar; buscador, cuatro países y asoma el quinto: 271 a 390 × 844 y 262 a 360 × 740, con la hoja
  // a su tope de 85 %); el buscador no toma el foco al abrir. En tableta y computadora flota bajo el campo: 300 de ancho y
  // tope de 292. Se cierra al elegir o al tocar fuera. No se guarda nada.
  test('«Tu celular»: la lista de países en su lugar en celular y flotando en tableta y computadora', async ({ page }) => {
    const anchos = esComputadora(page) ? [[1280, 800]] : [[390, 844, 271], [360, 740, 262], [768, 1024]];
    for (const [width, height, enLugar] of anchos) {
      await page.setViewportSize({ width, height });
      await visit(page, '/cuenta/datos');
      await page.getByRole('button', { name: 'Cambiar celular' }).click();
      const hoja = page.getByRole('dialog', { name: 'Tu celular' });
      const guardar = hoja.getByRole('button', { name: 'Guardar' });
      const lada = hoja.getByRole('button', { name: /^País: México, \+52/ });
      // De la orilla de abajo del campo a «Guardar» (la hoja de celular va pegada abajo: crece hacia arriba). Se espera a que
      // la hoja termine de subir.
      const hastaGuardar = async () => {
        const [c, g] = await Promise.all([lada.locator('..').boundingBox(), guardar.boundingBox()]);
        return Math.round(g!.y - (c!.y + c!.height));
      };
      let previo = -1;
      await expect
        .poll(async () => {
          const y = Math.round((await hoja.boundingBox())!.y);
          const quieta = y === previo;
          previo = y;
          return quieta;
        }, { intervals: [150] })
        .toBe(true);
      const antes = await hastaGuardar();
      await lada.click();
      const buscador = page.getByRole('combobox', { name: 'Busca tu país' });
      await expect(buscador).toBeVisible();
      const lista = page.getByRole('listbox', { name: 'Países' });
      const tarjeta = lista.locator('xpath=../..');
      const campo = (await lada.locator('..').boundingBox())!;
      const t = (await tarjeta.boundingBox())!;
      // Con el tope, rueda la lista y el buscador no se aplasta: mide sus 44.
      expect(Math.round((await buscador.locator('..').boundingBox())!.height), `a ${width}`).toBe(44);
      expect(Math.round(t.y - (campo.y + campo.height)), `a ${width}`).toBe(6);
      if (enLugar) {
        // Dentro de la hoja y a todo el ancho del campo; «Guardar» baja lo que mide la lista y nada queda tapado.
        await expect(hoja.getByRole('listbox', { name: 'Países' })).toBeVisible();
        expect([Math.round(t.x), Math.round(t.width)], `a ${width}`).toEqual([Math.round(campo.x), Math.round(campo.width)]);
        expect(Math.round(t.height), `a ${width}`).toBe(enLugar);
        expect((await guardar.boundingBox())!.y, `a ${width}`).toBeGreaterThanOrEqual(t.y + t.height);
        expect((await hastaGuardar()) - antes, `a ${width}`).toBe(Math.round(t.height) + 6);
        // La hoja no pasa de su tope (85 %) y no rueda.
        const h = (await hoja.boundingBox())!;
        expect(h.height, `a ${width}`).toBeLessThanOrEqual(Math.round(height * 0.85));
        expect(await hoja.evaluate((x) => x.scrollHeight - x.clientHeight), `a ${width}`).toBeLessThanOrEqual(0);
        // El teclado no sale solo: el buscador no toma el foco al abrir.
        await expect(buscador).not.toBeFocused();
        // Tocar fuera (el título) la cierra y «Guardar» regresa a su lugar.
        await hoja.getByRole('heading', { name: 'Tu celular' }).click();
        await expect(buscador).toHaveCount(0);
        expect(await hastaGuardar(), `a ${width}`).toBe(antes);
        // Elegir uno la cierra y deja el foco en la bandera.
        await lada.click();
        await page.getByRole('option', { name: /^Canadá/ }).click();
        await expect(buscador).toHaveCount(0);
        await expect(hoja.getByRole('button', { name: /^País: Canadá, \+1/ })).toBeFocused();
      } else {
        // Flota (fuera de la hoja), 300 de ancho y no más de 292 de alto con el buscador.
        await expect(hoja.getByRole('listbox', { name: 'Países' })).toHaveCount(0);
        expect(Math.round(t.width), `a ${width}`).toBe(300);
        expect(Math.round(t.height), `a ${width}`).toBe(292);
        expect(await hastaGuardar(), `a ${width}`).toBe(antes);
        await page.keyboard.press('Escape');
        await expect(buscador).toHaveCount(0);
      }
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
  });

  // Revisión de las tandas 4 y 5 de la 4c, punto 2: con la lista en su lugar abierta, Esc cierra solo la lista (con el foco
  // en la bandera o dentro de la lista) y la hoja se queda con lo escrito; el siguiente Esc ya cierra la hoja. No se guarda.
  test('«Tu celular» en celular: Esc con la lista en su lugar cierra solo la lista y no se pierde lo escrito', async ({ page }) => {
    test.skip(esComputadora(page), 'La lista en su lugar es de celular');
    await visit(page, '/cuenta/datos');
    await page.getByRole('button', { name: 'Cambiar celular' }).click();
    const hoja = page.getByRole('dialog', { name: 'Tu celular' });
    const numero = hoja.getByLabel('Celular', { exact: true });
    await numero.fill('998 112 2244');
    const lada = hoja.getByRole('button', { name: /^País: México, \+52/ });
    const buscador = page.getByRole('combobox', { name: 'Busca tu país' });
    // Con el foco en la bandera, como queda al abrirla.
    await lada.click();
    await expect(buscador).toBeVisible();
    await expect(lada).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(buscador).toHaveCount(0);
    await expect(hoja).toBeVisible();
    await expect(numero).toHaveValue('998 112 2244');
    await expect(lada).toBeFocused();
    // Con el foco dentro de la lista (el buscador): se cierra y el foco regresa a la bandera.
    await lada.click();
    await buscador.focus();
    await page.keyboard.press('Escape');
    await expect(buscador).toHaveCount(0);
    await expect(hoja).toBeVisible();
    await expect(numero).toHaveValue('998 112 2244');
    await expect(lada).toBeFocused();
    // Ya sin la lista, Esc cierra la hoja, como siempre.
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  // Revisión de las tandas 4 y 5 de la 4c, punto 8: con el celular acostado (568 × 320, aún hoja) lo demás de la hoja ya
  // pasa del tope y la lista en su lugar se quedaba sin alto. No baja de su buscador más un país; la hoja rueda. No hay
  // dibujo del celular acostado: solo se cuida que no se salga.
  test('«Tu celular» con el celular acostado: la lista en su lugar no baja del buscador y un país', async ({ page }) => {
    test.skip(esComputadora(page), 'La lista en su lugar es de celular');
    await page.setViewportSize({ width: 568, height: 320 });
    await visit(page, '/cuenta/datos');
    await page.getByRole('button', { name: 'Cambiar celular' }).click();
    const hoja = page.getByRole('dialog', { name: 'Tu celular' });
    await hoja.getByRole('button', { name: /^País: México, \+52/ }).click();
    const buscador = page.getByRole('combobox', { name: 'Busca tu país' });
    await expect(buscador).toBeAttached();
    const lista = hoja.getByRole('listbox', { name: 'Países' });
    const tarjeta = lista.locator('xpath=../..');
    const [t, b, p] = await Promise.all([tarjeta.boundingBox(), buscador.locator('..').boundingBox(), page.getByRole('option').first().boundingBox()]);
    // El buscador y el primer país, dentro de la tarjeta (6 de relleno).
    expect(Math.round(b!.y - t!.y)).toBe(6);
    expect(Math.round(t!.y + t!.height - (p!.y + p!.height))).toBeGreaterThanOrEqual(6);
    expect(Math.round(t!.height)).toBe(6 + 44 + 8 + 44 + 6);
  });

  test('enseña sus datos con «Cambiar», su salud, cerrar en todos y cómo borrar su cuenta', async ({ page }) => {
    await visit(page, '/cuenta/datos');
    await expect(page.getByRole('heading', { level: 1, name: 'Mis datos' })).toBeVisible();
    for (const nombre of ['Cambiar nombre y apellido', 'Cambiar celular', 'Cambiar cumpleaños', 'Cambiar correo']) {
      await expect(page.getByRole('button', { name: nombre })).toBeVisible();
    }
    // Sus datos, en su tarjeta (el menú de un lado también lleva su nombre).
    const tusDatos = page.getByRole('region', { name: 'Tus datos' });
    await expect(tusDatos.getByText('Sofía Martínez', { exact: true })).toBeVisible();
    await expect(tusDatos.getByText('+52 998 111 5530', { exact: true })).toBeVisible();
    await expect(tusDatos.getByText('14 de marzo')).toBeVisible();
    await expect(tusDatos.getByText('sofia@prueba.mx')).toBeVisible();
    await expect(page.getByText(/Nos diste tu permiso el|Aún no nos cuentas cómo llegas/)).toBeVisible();
    // Las dos palabras van en dos `span` (`lg:hidden` y `hidden lg:inline`): `getByText` no mira el CSS, así que se prueban por partes.
    await expect(page.getByText(/^También cierra la sesión en/)).toBeVisible();
    await expect(page.getByText(esComputadora(page) ? 'esta computadora' : 'este celular', { exact: true })).toBeVisible();
    await expect(page.getByText(esComputadora(page) ? 'este celular' : 'esta computadora', { exact: true })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Cerrar en todos mis dispositivos' })).toBeVisible();
    // «Datos del estudio» de arranque trae WhatsApp: la liga abre el chat con el mensaje escrito, en otra pestaña.
    const wa = page.getByRole('link', { name: 'Escríbenos' });
    await expect(wa).toHaveAttribute('href', /^https:\/\/wa\.me\/\d+\?text=Hola%2C%20soy%20Sof%C3%ADa%20Mart%C3%ADnez\.%20Quiero%20borrar%20mi%20cuenta/);
    await expect(wa).toHaveAttribute('target', '_blank');
    // A1 del C8: el lector dice que se abre en WhatsApp (texto escondido; la liga se ve igual).
    await expect(wa).toHaveAccessibleName('Escríbenos (se abre en WhatsApp)');
    await revisarAccesibilidad(page);
  });

  // Primera crítica, PC5 (`l-mis`, `l-hco`): el contacto de emergencia es un renglón de Mis datos con su hoja. Cambia a Sofía y
  // la deja como estaba (sin contacto); las pruebas de la alumna corren de una en una (`workers: 1`).
  test('el contacto de emergencia: «Agregar», su hoja con nombre y celular, el error del celular corto y «Cambiar»', async ({ page }) => {
    await visit(page, '/cuenta/datos');
    const datos = page.getByRole('region', { name: 'Tus datos' });
    await expect(datos.getByText('Sin contacto', { exact: true })).toBeVisible();
    await datos.getByRole('button', { name: 'Agregar tu contacto de emergencia' }).click();
    const hoja = page.getByRole('dialog', { name: 'Tu contacto de emergencia' });
    const nombre = hoja.getByLabel('Su nombre');
    const cel = hoja.getByLabel('Su celular');
    // Uno por renglón (`l-hco`).
    expect((await cel.boundingBox())!.y).toBeGreaterThan((await nombre.boundingBox())!.y + 40);
    // Nombre y celular van juntos (usuario, 2026-12-16): uno sin el otro, el aviso bajo el que falta.
    await nombre.fill('Laura Martínez');
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(hoja.getByText('Escribe su celular.')).toBeVisible();
    await expect(cel).toHaveAccessibleDescription('Escribe su celular.');
    await nombre.fill('');
    await cel.fill('998 301 7722');
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(hoja.getByText('Escribe su nombre.')).toBeVisible();
    await nombre.fill('Laura Martínez');
    await expect(hoja.getByText('Escribe su nombre.')).toHaveCount(0);
    await cel.fill('998 301 77');
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(hoja.getByText('A su celular le faltan números: son 10.')).toBeVisible();
    await cel.fill('998 301 7722');
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Listo: guardamos tu contacto.')).toBeVisible();
    await expect(datos.getByText('998 301 7722', { exact: true })).toBeVisible();
    await expect(datos.getByText('Laura Martínez', { exact: false })).toBeVisible();
    // Uno de otro país se guarda con su lada.
    await datos.getByRole('button', { name: 'Cambiar tu contacto de emergencia' }).click();
    await expect(hoja.getByLabel('Su nombre')).toHaveValue('Laura Martínez');
    await hoja.getByLabel('Su celular').fill('+1 415 555 2671');
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(datos.getByText('+1 415 555 2671', { exact: true })).toBeVisible();
    // Se quita vaciando los dos: vuelve a «Sin contacto» (así Sofía queda como estaba).
    await datos.getByRole('button', { name: 'Cambiar tu contacto de emergencia' }).click();
    await hoja.getByLabel('Su nombre').fill('');
    await hoja.getByLabel('Su celular').fill('');
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(datos.getByText('Sin contacto', { exact: true })).toBeVisible();
  });

  test('en computadora la columna va al centro del panel', async ({ page }) => {
    test.skip(!esComputadora(page), 'Solo en computadora');
    await visit(page, '/cuenta/datos');
    // El esqueleto (`loading.tsx`) también trae `data-mis-datos`: mientras llega la página están los dos (CI de reservas-3a
    // 50593272391, «flaky»: el modo estricto encontró 2). Se mide la página, que es la que trae «Tus datos».
    await expect(page.locator('section[aria-label="Tus datos"]')).toBeVisible();
    await expect(page.locator('[data-mis-datos]')).toHaveCount(1);
    const col = await page.locator('[data-mis-datos]').boundingBox();
    const main = await page.locator('main').boundingBox();
    expect(col!.width).toBe(560);
    expect(Math.abs(col!.x + col!.width / 2 - (main!.x + main!.width / 2))).toBeLessThanOrEqual(1);
  });
});

// Una sola alumna nueva por ancho para todo lo que cambia datos: cada cuenta nueva entra con código, y Better Auth
// deja 20 por minuto por IP. El orden importa: cerrar en todos va al final.
test('Mis datos con una alumna propia: sus datos, su correo y cerrar en todos mis dispositivos', async ({ page, context }) => {
  // Cada intento con su propia alumna: el primero ya cambió su nombre y su correo, y el reintento (o `--repeat-each`)
  // chocaba con la cuenta que dejó. El primero sigue con los correos de siempre.
  const info = test.info();
  const vuelta = info.retry || info.repeatEachIndex ? `-${info.repeatEachIndex}-${info.retry}` : '';
  const antes = await alumnaLista(page, `datos${vuelta}`);
  await visit(page, '/cuenta/datos');
  // Por su etiqueta y no por su rol: con una hoja abierta, lo de atrás queda fuera del árbol de accesibilidad.
  const tusDatos = page.locator('section[aria-label="Tus datos"]');

  await test.step('el nombre: el error junto al campo, y al guardar el aviso arriba', async () => {
    await page.getByRole('button', { name: 'Cambiar nombre y apellido' }).click();
    const hoja = page.getByRole('dialog', { name: 'Tu nombre' });
    await revisarAccesibilidad(page);
    // Con ✕ y sin «Cancelar» (D-69; crítica 1, 2026-12-15); en computadora, ventana de 520 (antes 440).
    await expect(hoja.getByRole('button', { name: 'Cerrar' })).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Cancelar' })).toHaveCount(0);
    if (esComputadora(page)) expect((await hoja.boundingBox())!.width).toBe(520);
    await hoja.getByLabel('Nombre', { exact: true }).fill('');
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(hoja.getByText('Escribe tu nombre.')).toBeVisible();
    await hoja.getByLabel('Nombre', { exact: true }).fill('Renata Sofía');
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('Listo: cambiamos tu nombre.')).toBeVisible();
    await avisoArriba(page);
    await expect(tusDatos.getByText('Renata Sofía Solís')).toBeVisible();
  });

  await test.step('el celular: sin internet, el aviso a 16 px de «Guardar»', async () => {
    await page.getByRole('button', { name: 'Cambiar celular' }).click();
    const hoja = page.getByRole('dialog', { name: 'Tu celular' });
    await expect(hoja.getByRole('button', { name: 'Cerrar' })).toBeVisible();
    // Le faltan números: el texto del dibujo de la 4c (`f-cel-*`, «Le faltan números»), bajo el campo.
    await hoja.getByLabel('Celular', { exact: true }).fill('99811');
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(hoja.getByLabel('Celular', { exact: true })).toHaveAccessibleDescription('A tu celular le faltan números: son 10.');
    await hoja.getByLabel('Celular', { exact: true }).fill('9981122244');
    await context.setOffline(true);
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    const error = hoja.locator('#dato-falla');
    await expect(error).toBeVisible();
    // Sin «Cancelar» (D-69; crítica 1, 2026-12-15): el aviso es lo último del pie.
    expect(await aireDelError(error)).toEqual({ arriba: 16, abajo: null });
    // A2: a todo el ancho de la hoja (el de «Guardar») y a la izquierda, como `.e2-err` del dibujo.
    const guardar = (await hoja.getByRole('button', { name: 'Guardar' }).boundingBox())!;
    const caja = (await error.boundingBox())!;
    expect([Math.round(caja.x), Math.round(caja.width)]).toEqual([Math.round(guardar.x), Math.round(guardar.width)]);
    expect(await error.evaluate((e) => getComputedStyle(e).textAlign)).toBe('left');
    expect(await iconoDelError(error)).toMatchObject({ arriba: 2, hueco: 6 });
    await context.setOffline(false);
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Listo: cambiamos tu celular.')).toBeVisible();
    await expect(tusDatos.getByText('+52 998 112 2244', { exact: true })).toBeVisible();
  });

  await test.step('el cumpleaños, en sus tres campos', async () => {
    await page.getByRole('button', { name: 'Cambiar cumpleaños' }).click();
    const hoja = page.getByRole('dialog', { name: 'Tu cumpleaños' });
    await expect(hoja.getByRole('button', { name: 'Cerrar' })).toBeVisible();
    await expect(hoja.getByLabel('Día')).toHaveValue('14');
    await expect(hoja.getByLabel('Mes', { exact: true })).toHaveValue('Marzo');
    await hoja.getByLabel('Mes', { exact: true }).fill('5');
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Listo: cambiamos tu cumpleaños.')).toBeVisible();
    await expect(tusDatos.getByText('14 de mayo')).toBeVisible();
  });

  await test.step('la ✕ cierra sin cambiar nada', async () => {
    await page.getByRole('button', { name: 'Cambiar celular' }).click();
    await page.getByRole('dialog', { name: 'Tu celular' }).getByRole('button', { name: 'Cerrar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  await test.step('el correo: los errores del primer paso, el código equivocado y, con el bueno, el correo nuevo', async () => {
    const nuevo = correoDe(page, `datos-nuevo${vuelta}`);
    await page.getByRole('button', { name: 'Cambiar correo' }).click();
    const hoja = page.getByRole('dialog', { name: 'Tu correo nuevo' });
    const compu = esComputadora(page);
    // En celular y tableta (`i-cor-*` de la 4c), un renglón de apoyo y sin «Mientras…»; en la ventana de computadora, como el 2f.
    const apoyo1 = compu ? 'Te mandamos un código a ese correo para confirmar que es tuyo.' : 'Te mandamos un código para confirmarlo.';
    await expect(hoja.getByText(apoyo1)).toBeVisible();
    if (!compu) {
      // En celular el apoyo va en su renglón, a todo el ancho de la hoja (el del campo), bajo el título y la ✕, a 8 px.
      // Se mide con la hoja ya arriba: sube en 500 ms, y medir cada pieza por separado mientras sube (en la CI, 8 px entre
      // el renglón y el título) daba 16 en vez de 8.
      await expect(hoja).not.toHaveAttribute('data-starting-style');
      await hoja.evaluate(() => Promise.all(document.getAnimations().filter((x) => x.effect?.getComputedTiming().iterations !== Infinity).map((x) => x.finished.catch(() => null))));
      const renglon = (await hoja.getByText(apoyo1).locator('..').boundingBox())!;
      const campo = (await hoja.getByLabel('Tu correo nuevo').boundingBox())!;
      const cerrar = (await hoja.getByRole('button', { name: 'Cerrar' }).boundingBox())!;
      const titulo = (await hoja.getByRole('heading', { name: 'Tu correo nuevo' }).boundingBox())!;
      expect([Math.round(renglon.x), Math.round(renglon.width)]).toEqual([Math.round(campo.x), Math.round(campo.width)]);
      expect(Math.round(renglon.y - Math.max(cerrar.y + cerrar.height, titulo.y + titulo.height))).toBe(8);
      // «Mis datos» y el título, juntos a la izquierda de la ✕.
      expect(titulo.x + titulo.width).toBeLessThanOrEqual(cerrar.x);
    }
    if (compu) await expect(hoja.getByText(`Mientras, sigues entrando con ${antes}.`)).toBeVisible();
    else await expect(hoja.getByText(`Mientras, sigues entrando con ${antes}.`)).toBeHidden();
    await hoja.getByLabel('Tu correo nuevo').fill(antes);
    await hoja.getByRole('button', { name: 'Enviarme un código' }).click();
    await expect(hoja.getByText('Ese ya es tu correo.')).toBeVisible();
    // Con el error, el error va solo: el renglón de apoyo se va (en celular y tableta).
    if (!compu) await expect(hoja.getByText(apoyo1)).toBeHidden();
    await hoja.getByLabel('Tu correo nuevo').fill('datos-nuevo@prueba');
    await hoja.getByRole('button', { name: 'Enviarme un código' }).click();
    await expect(hoja.getByText('A ese correo le falta algo. ¿Lo revisas?')).toBeVisible();
    await hoja.getByLabel('Tu correo nuevo').fill(nuevo);
    // A2: sin internet, el aviso a todo el ancho y a la izquierda (`.e2-err`); «Mientras…» sigue al centro.
    await context.setOffline(true);
    await hoja.getByRole('button', { name: 'Enviarme un código' }).click();
    const falla = hoja.locator('#correo-falla');
    await expect(falla).toBeVisible();
    const enviar = (await hoja.getByRole('button', { name: 'Enviarme un código' }).boundingBox())!;
    const caja = (await falla.boundingBox())!;
    expect([Math.round(caja.x), Math.round(caja.width)]).toEqual([Math.round(enviar.x), Math.round(enviar.width)]);
    expect(await falla.evaluate((e) => getComputedStyle(e).textAlign)).toBe('left');
    expect(await aireDelError(falla)).toEqual({ arriba: 16, abajo: null });
    await context.setOffline(false);
    await hoja.getByRole('button', { name: 'Enviarme un código' }).click();

    const codigo = page.getByRole('dialog', { name: 'Escribe tu código.' });
    // Celular y tableta: la misma pieza que Entrar, un renglón («Lo mandamos a …», o solo el correo si no cabe) y sin las tres
    // notas. Computadora: como el 2f.
    if (compu) {
      await expect(codigo.getByText(`Lo mandamos a ${nuevo}. Se confirma solo al sexto número.`)).toBeVisible();
      await expect(codigo.getByText(`Mientras, sigues entrando con ${antes}.`)).toBeVisible();
      await expect(codigo.getByText('¿No te llega? Búscalo en Spam o en Promociones.')).toBeVisible();
    } else {
      await expect(codigo.locator('[data-correo-mandado]')).toBeVisible();
      await expect(codigo.locator('[data-correo-mandado]')).toContainText(nuevo);
      await expect(codigo.getByText(/Se confirma solo al sexto número/)).toBeHidden();
      await expect(codigo.getByText(`Mientras, sigues entrando con ${antes}.`)).toBeHidden();
      await expect(codigo.getByText('¿No te llega? Búscalo en Spam o en Promociones.')).toBeHidden();
    }
    await expect(codigo.getByText(/^Reenviar en 0:\d\d$/)).toBeVisible();
    await revisarAccesibilidad(page);
    await codigo.getByLabel('Tu código de 6 números').fill(String(CODIGO) === '111111' ? '222222' : '111111');
    await expect(codigo.getByText('Mmm, ese código no coincide. ¿Puedes revisarlo de nuevo?')).toBeVisible();
    // Con el error, el error va solo (celular y tableta).
    if (!compu) await expect(codigo.locator('[data-correo-mandado]')).toBeHidden();
    // Con el error, la cuenta atrás sigue y «Enviarme otro código» no aparece antes de tiempo.
    await expect(codigo.getByText(/^Reenviar en 0:\d\d$/)).toBeVisible();
    await expect(codigo.getByRole('button', { name: 'Enviarme otro código' })).toHaveCount(0);
    await expect(tusDatos.getByText(antes)).toBeVisible();

    await codigo.getByLabel('Tu código de 6 números').fill(CODIGO);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // `h-av-cor-*` de la 4c: en celular y tableta, «Listo: cambiamos tu correo.»; en computadora, el largo con el correo.
    await expect(page.getByText(esComputadora(page) ? `Listo. Desde ahora entras con ${nuevo}.` : 'Listo: cambiamos tu correo.')).toBeVisible();
    await avisoArriba(page);
    await expect(tusDatos.getByText(nuevo)).toBeVisible();
  });

  await test.step('«Escribir otro correo» regresa al primer paso con lo escrito', async () => {
    await page.getByRole('button', { name: 'Cambiar correo' }).click();
    await page.getByRole('dialog').getByLabel('Tu correo nuevo').fill(correoDe(page, 'datos-otro'));
    await page.getByRole('dialog').getByRole('button', { name: 'Enviarme un código' }).click();
    await page.getByRole('dialog', { name: 'Escribe tu código.' }).getByRole('button', { name: 'Escribir otro correo' }).click();
    await expect(page.getByRole('dialog', { name: 'Tu correo nuevo' }).getByLabel('Tu correo nuevo')).toHaveValue(correoDe(page, 'datos-otro'));
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  await test.step('«Cerrar en todos mis dispositivos» la saca, la manda a Entrar y «atrás» no regresa', async () => {
    await page.getByRole('button', { name: 'Cerrar en todos mis dispositivos' }).click();
    await expect(page).toHaveURL(/\/entrar$/);
    await page.goBack();
    await expect(page).not.toHaveURL(/\/cuenta\/datos$/);
    await visit(page, '/cuenta/datos');
    await expect(page).toHaveURL(/\/entrar/);
  });
});

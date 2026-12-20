import { expect, test, type Page } from '@playwright/test';
import { COACH, DUENA, revisarAccesibilidad, visit } from './helpers';
import { NUEVO, PUESTOS_RE, crearPuestoConPantalla, paginaDe, quitarPuestoConPantalla, tocar, unico, verPermiso } from './puestos-comun';

// La página del puesto (plan de Ajustes, B3; spec parte 1, sección 9, «La página del puesto»). Lo que escribe en la base
// va solo en computadora. Quitar un puesto que alguien tiene, y la hoja que cambia porque alguien entró mientras tanto,
// necesitan Agregar persona: los prueba B6 (tests/e2e/puestos-con-gente.spec.ts).

/**
 * Detiene lo que la página del puesto manda a guardar o quitar: el servidor ya contestó (o no hubo internet) y la respuesta
 * espera a `soltar`. Da cuántas veces se mandó y la clave del puesto creado, para quitarlo al final.
 */
async function detener(page: Page, { sinInternet = false } = {}) {
  const visto = { veces: 0, clave: '' };
  let soltar = () => {};
  const espera = new Promise<void>((ok) => (soltar = ok));
  await page.route('**/panel/usuarios/puestos/**', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    visto.veces += 1;
    if (sinInternet) {
      await espera;
      return route.abort('internetdisconnected');
    }
    const respuesta = await route.fetch();
    visto.clave ||= /p_[a-z0-9]{10}/.exec(await respuesta.text())?.[0] ?? '';
    await espera;
    await route.fulfill({ response: respuesta });
  });
  return { visto, soltar };
}

/** Detiene la otra pantalla: la lectura de `ruta` espera a `soltar`. Da cuántas veces se pidió. */
async function detenerPantalla(page: Page, ruta: string) {
  const visto = { veces: 0 };
  let soltar = () => {};
  const espera = new Promise<void>((ok) => (soltar = ok));
  await page.route(
    (url) => url.pathname === ruta,
    async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      visto.veces += 1;
      await espera;
      await route.continue();
    },
  );
  return { visto, soltar };
}

/** Lo que hace un enlace del panel o una relectura, sin pasar por uno (todavía no hay enlaces a la página del puesto). */
type ConRouter = { next: { router: { push: (a: string) => void; refresh: () => void } } };
const irA = (page: Page, ruta: string) => page.evaluate((a) => (window as unknown as ConRouter).next.router.push(a), ruta);
const releer = (page: Page) => page.evaluate(() => (window as unknown as ConRouter).next.router.refresh());

test.describe('con Gerencia', () => {
  test.use({ storageState: DUENA });

  test('un puesto nuevo: el botón dice qué falta y abajo, qué va a ver', async ({ page }) => {
    await visit(page, NUEVO);
    await expect(page.getByRole('heading', { level: 1, name: 'Puesto nuevo' })).toBeVisible();
    const crear = page.locator('[data-guardar]');
    await expect(crear).toHaveText('Ponle nombre primero');
    await expect(crear).toBeDisabled();
    await expect(page.getByText('Todavía no puede hacer nada')).toBeVisible();
    await expect(page.getByText('Empieza con todo apagado', { exact: false })).toHaveCount(0);
    await expect(page.getByText('Vale para quien invites después', { exact: false })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Quitar este puesto' })).toHaveCount(0);
    await expect(page.getByLabel('¿Cómo se llama el puesto?')).toHaveAttribute('placeholder', 'Por ejemplo: Redes');

    await page.getByLabel('¿Cómo se llama el puesto?').fill('Redes');
    await expect(page.getByText('5 de 24')).toBeVisible();
    await expect(crear).toHaveText('Prende algo primero');
    await tocar(page, 'Tu página', 'Editar el equipo');
    await expect(page.getByText('Va a ver 3 partes del panel')).toBeVisible();
    await expect(page.getByText('Inicio, Ajustes y Cuenta.')).toBeVisible();
    await expect(crear).toHaveText('Crear el puesto');
    await expect(crear).toBeEnabled();
    // Abrir un grupo o prender un permiso no manda nada.
    await expect(page).toHaveURL(/\/puestos\/nuevo$/);
    await revisarAccesibilidad(page);
  });

  test('en computadora, los grupos van en pestañas que se recorren con las flechas', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Las pestañas de los grupos son de computadora; en celular van desplegables.');
    await visit(page, NUEVO);
    const clases = page.getByRole('tab', { name: /^Clases/ });
    await expect(clases).toHaveAttribute('aria-selected', 'true');
    await expect(clases).toContainText('0 de');
    await clases.focus();
    await page.keyboard.press('ArrowDown');
    const salud = page.getByRole('tab', { name: /^Salud/ });
    await expect(salud).toBeFocused();
    await expect(salud).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tabpanel')).toContainText('Ver lo de salud');
    await page.keyboard.press('End');
    await expect(page.getByRole('tab', { name: /^Accesos/ })).toBeFocused();
    await page.keyboard.press('Home');
    await expect(clases).toBeFocused();
    // Con Tab, del grupo se pasa a sus permisos, y después de ellos viene el botón.
    await page.keyboard.press('Tab');
    await expect(page.getByRole('switch', { name: 'Ver todas las clases' })).toBeFocused();
    const ultimo = page.getByRole('switch', { name: 'Agregar una clase o abrir un día antes' });
    await ultimo.focus();
    await page.keyboard.press('Space');
    await expect(ultimo).toBeChecked();
    await page.getByLabel('¿Cómo se llama el puesto?').fill('Redes');
    await ultimo.focus();
    await page.keyboard.press('Tab');
    await expect(page.locator('[data-guardar]')).toBeFocused();
    // «N de M» cambia al prender.
    await tocar(page, 'Tu página', 'Editar el equipo');
    await expect(page.getByRole('tab', { name: /^Tu página/ })).toContainText('1 de 6');
    // El interruptor, también con el teclado.
    const sw = page.getByRole('switch', { name: 'Editar el equipo' });
    await sw.focus();
    await page.keyboard.press('Space');
    await expect(sw).not.toBeChecked();
    await expect(page.getByRole('tab', { name: /^Tu página/ })).toContainText('0 de 6');
  });

  test('en celular, los grupos van en desplegables, uno abierto a la vez, y lo tocado no se va de la pantalla', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Los desplegables son de celular (y de cuando no caben dos columnas).');
    await visit(page, NUEVO);
    const grupo = (nombre: string) => page.getByRole('button', { name: new RegExp(`^${nombre}`) });
    await expect(page.getByRole('tab')).toHaveCount(0);
    // Abre en el primero; tocarlo lo cierra y volver a tocarlo lo abre.
    await expect(grupo('Clases')).toHaveAttribute('aria-expanded', 'true');
    await grupo('Clases').tap();
    await expect(grupo('Clases')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('switch')).toHaveCount(0);
    await grupo('Clases').tap();
    const primero = page.getByRole('switch', { name: 'Ver todas las clases' });
    await expect(primero).toBeVisible();

    // Con el dedo y con el teclado, «N de M» cuenta lo prendido.
    await primero.tap();
    await expect(primero).toBeChecked();
    await expect(grupo('Clases')).toContainText('1 de 12');
    await page.keyboard.press('Space');
    await expect(primero).not.toBeChecked();
    await expect(grupo('Clases')).toContainText('0 de 12');

    // Abrir otro cierra el de arriba, que es más alto que la pantalla: el que se tocó se queda donde estaba.
    await grupo('Tu página').scrollIntoViewIfNeeded();
    const antes = (await grupo('Tu página').boundingBox())!.y;
    await grupo('Tu página').tap();
    await expect(grupo('Clases')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('switch', { name: 'Editar el equipo' })).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Ver todas las clases' })).toHaveCount(0);
    expect(Math.abs((await grupo('Tu página').boundingBox())!.y - antes)).toBeLessThanOrEqual(2);
    await revisarAccesibilidad(page);
  });

  test('dos columnas desde 1024 con el menú abierto; en tableta, y a 1024 con la letra «Más grande», los grupos se abren', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Aquí se prueban todos los anchos.');
    for (const [width, letra, dos] of [[768, '', false], [1024, '', true], [1024, 'mas-grande', false], [1280, '', true], [1280, 'mas-grande', true], [1440, '', true]] as const) {
      await page.setViewportSize({ width, height: 900 });
      await visit(page, NUEVO);
      if (letra) await page.evaluate((l) => void (document.documentElement.dataset.letra = l), letra);
      const de = `a ${width} ${letra}`;
      await expect(page.getByRole('tab', { name: /^Clases/ }), de).toHaveCount(dos ? 1 : 0);
      await expect(page.getByRole('button', { name: /^Clases/ }), de).toHaveCount(dos ? 0 : 1);
      // Nada se sale ni se parte: ni la página ni un renglón de permiso.
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), de).toBe(0);
    }
  });

  test('a 1024 con la barra de desplazamiento de Windows (15 a 17 px; aquí hasta 32) siguen las dos columnas y nada se sale', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Es de computadora.');
    // Playwright esconde la barra: se le quita ese ancho a la página por la derecha, como lo haría ella.
    for (const barra of [17, 32]) {
      await page.setViewportSize({ width: 1024, height: 900 });
      await visit(page, NUEVO);
      await page.addStyleTag({ content: `html { padding-right: ${barra}px }` });
      const de = `con ${barra} px de barra`;
      await expect(page.getByRole('tab', { name: /^Clases/ }), de).toHaveCount(1);
      // Cada renglón de permiso de la derecha, entero dentro de su columna.
      const fuera = await page.evaluate(() => {
        const columna = document.querySelector('[role="tabpanel"]')!.getBoundingClientRect();
        return [...document.querySelectorAll('[role="tabpanel"] [role="switch"]')].filter((s) => s.getBoundingClientRect().right > columna.right + 0.5).length;
      });
      expect(fuera, de).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), de).toBe(0);
    }
  });

  test('un nombre de 24 letras sin espacios y la letra «Más grande» no se salen', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Escribe en la base: solo en computadora (aquí se prueban todos los anchos).');
    const nombre = unico('WWWWWWWWWWWWWW', info).replace(/ /g, 'W').padEnd(24, 'W');
    expect(nombre).toHaveLength(24);
    const clave = await crearPuestoConPantalla(page, nombre, [{ grupo: 'Tu página', permiso: 'Editar el equipo' }]);
    const seSale = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    for (const width of [390, 768, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await visit(page, paginaDe(clave));
      await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
      await expect(page.getByRole('switch', { name: 'Editar el equipo' })).toBeVisible();
      expect(await seSale(), `la página a ${width}`).toBe(0);
      const titulo = page.getByRole('heading', { level: 1 });
      expect(await titulo.evaluate((h) => h.scrollWidth - h.clientWidth), `el título a ${width}`).toBeLessThanOrEqual(0);
      await page.getByRole('button', { name: 'Quitar este puesto' }).click();
      const hoja = page.getByRole('dialog');
      await expect(hoja).toBeVisible();
      expect(await hoja.evaluate((h) => Math.max(...[h, ...h.querySelectorAll('*')].map((e) => e.getBoundingClientRect().right)) - h.getBoundingClientRect().right), `la hoja a ${width}`).toBeLessThanOrEqual(1);
      await hoja.getByRole('button', { name: 'No, dejarlo' }).click();
      await expect(hoja).toBeHidden();
    }
    await quitarPuestoConPantalla(page, clave);
  });

  for (const repetido of ['  recepción ', 'Coaches']) {
    test(`«${repetido.trim()}» ya está tomado: el error va en el campo y se queda lo prendido (duda 1)`, async ({ page }) => {
      await visit(page, NUEVO);
      const campo = page.getByLabel('¿Cómo se llama el puesto?');
      await campo.fill(repetido);
      await tocar(page, 'Tu página', 'Editar el equipo');
      await page.locator('[data-guardar]').click();
      await expect(page.getByText('Ya hay un puesto que se llama así. Ponle otro nombre.')).toBeVisible();
      await expect(campo).toHaveAttribute('aria-invalid', 'true');
      await expect(campo).toBeFocused();
      await expect(campo).toHaveValue(repetido);
      await expect(await verPermiso(page, 'Tu página', 'Editar el equipo')).toBeChecked();
      await expect(page).toHaveURL(/\/puestos\/nuevo$/);
    });
  }

  test('los tres de siempre: el nombre con candado y sin «Quitar este puesto»', async ({ page }) => {
    for (const [clave, nombre] of [['coach', 'Coach'], ['recepcion', 'Recepción'], ['duena', 'Gerencia']] as const) {
      await visit(page, paginaDe(clave));
      await expect(page.getByRole('heading', { level: 1, name: nombre })).toBeVisible();
      await expect(page.getByText('El nombre de este puesto no se cambia')).toBeVisible();
      await expect(page.getByLabel('¿Cómo se llama el puesto?')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Quitar este puesto' })).toHaveCount(0);
      await expect(page.getByText('Vale para quien invites después. Quien ya tiene cuenta se queda como está.')).toBeVisible();
      await expect(page.locator('[data-guardar]')).toHaveText('Cambia algo primero');
    }
    // En «con qué empieza» Gerencia, «Decidir quién entra al panel» no lleva candado (lo cuidan las reglas del servidor).
    await expect(await verPermiso(page, 'Accesos', 'Decidir quién entra al panel')).toBeEnabled();
    await revisarAccesibilidad(page);
  });

  test('salir con cambios pregunta; «Salir sin guardar» regresa a «Puestos»', async ({ page, isMobile }) => {
    await visit(page, paginaDe('recepcion'));
    const guardar = page.locator('[data-guardar]');
    await tocar(page, 'Tu página', 'Editar la galería');
    await expect(guardar).toHaveText('Guardar');
    const salir = async () => {
      if (isMobile) await page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' }).click();
      else await page.getByRole('navigation', { name: 'Dónde estás' }).getByRole('link', { name: 'Permisos' }).click();
    };
    await salir();
    const pregunta = page.getByRole('alertdialog', { name: '¿Salir sin guardar?' });
    await pregunta.getByRole('button', { name: 'Cancelar' }).click();
    await expect(pregunta).toBeHidden();
    await expect(guardar).toHaveText('Guardar');
    await salir();
    await page.getByRole('alertdialog', { name: '¿Salir sin guardar?' }).getByRole('button', { name: 'Salir sin guardar' }).click();
    await expect(page).toHaveURL(PUESTOS_RE);
  });

  test('crear, renombrar, cambiar con qué empieza y quitar un puesto agregado', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Escribe en la base: solo en computadora.');
    const nombre = unico('Redes', info);
    const clave = await crearPuestoConPantalla(page, nombre, [{ grupo: 'Tu página', permiso: 'Editar el equipo' }]);
    await expect(page.getByText(`Listo. «${nombre}» ya está entre tus puestos.`)).toBeVisible();

    const pagina = paginaDe(clave);
    await visit(page, pagina);
    await expect(page.getByRole('heading', { level: 1, name: nombre })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Dónde estás' }).getByRole('link', { name: 'Permisos' })).toHaveAttribute('href', '/panel/usuarios?lado=puestos');
    await expect(page.getByRole('navigation', { name: 'Dónde estás' })).toContainText(nombre);
    // Abre en el grupo que tiene algo prendido.
    await expect(page.getByRole('tab', { name: /^Tu página/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('switch', { name: 'Editar el equipo' })).toBeChecked();
    await expect(page.getByText('Vale para quien invites después. Quien ya tiene cuenta se queda como está.')).toBeVisible();
    const guardar = page.locator('[data-guardar]');
    await expect(guardar).toHaveText('Cambia algo primero');
    await revisarAccesibilidad(page);

    // Renombrar cuenta como cambio aunque no se toque un interruptor.
    const otro = unico('Contenido', info);
    await page.getByLabel('¿Cómo se llama el puesto?').fill(otro);
    await expect(guardar).toHaveText('Guardar');
    await guardar.click();
    await expect(page).toHaveURL(PUESTOS_RE);
    await expect(page.getByText(`Listo. Guardamos «${otro}».`)).toBeVisible();

    // Cambiar con qué empieza, sin tocar el nombre.
    await visit(page, pagina);
    await tocar(page, 'Tu página', 'Editar la galería');
    await guardar.click();
    await expect(page).toHaveURL(PUESTOS_RE);
    await expect(page.getByText(`Listo. Guardamos con qué empieza ${otro}.`)).toBeVisible();

    // Quitar: primero pregunta; «No, dejarlo» no quita nada.
    await visit(page, pagina);
    await page.getByRole('button', { name: 'Quitar este puesto' }).click();
    const hoja = page.getByRole('dialog', { name: `¿Quitar el puesto de ${otro}?` });
    await expect(hoja.getByText('Lo puedes volver a crear cuando quieras.')).toBeVisible();
    await expect(hoja.getByText('Nadie lo tiene.')).toBeVisible();
    expect((await hoja.getByText('Nadie lo tiene.').boundingBox())!.y).toBeLessThan((await hoja.getByText('Lo puedes volver a crear cuando quieras.').boundingBox())!.y);
    await revisarAccesibilidad(page);
    await hoja.getByRole('button', { name: 'No, dejarlo' }).click();
    await expect(hoja).toBeHidden();
    await page.getByRole('button', { name: 'Quitar este puesto' }).click();
    await page.getByRole('dialog', { name: `¿Quitar el puesto de ${otro}?` }).getByRole('button', { name: 'Sí, quitarlo' }).click();
    await expect(page).toHaveURL(PUESTOS_RE);
    await expect(page.getByText(`Listo. Quitamos el puesto de ${otro}.`)).toBeVisible();

    // Un enlace viejo lleva a «Puestos», sin error.
    await visit(page, pagina);
    await expect(page).toHaveURL(PUESTOS_RE);
    await expect(page.getByText('Ese puesto ya no existe.', { exact: false })).toHaveCount(0);
  });

  test('mientras guarda no se cambia nada: lo que se toca no iría en lo mandado', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Escribe en la base: solo en computadora.');
    const clave = await crearPuestoConPantalla(page, unico('Ventas', info), [{ grupo: 'Tu página', permiso: 'Editar el equipo' }]);
    await visit(page, paginaDe(clave));
    await tocar(page, 'Tu página', 'Publicar');
    const { soltar } = await detener(page);
    await page.locator('[data-guardar]').click();
    await expect(page.locator('[data-guardar]')).toHaveText('Guardando…');
    const galeria = page.getByRole('switch', { name: 'Editar la galería' });
    await galeria.click();
    await expect.soft(galeria).not.toBeChecked();
    await expect.soft(page.getByLabel('¿Cómo se llama el puesto?')).not.toBeEditable();
    await expect.soft(page.getByRole('button', { name: 'Quitar este puesto' })).toBeDisabled();
    soltar();
    await expect(page).toHaveURL(PUESTOS_RE);
    await page.unrouteAll({ behavior: 'wait' });
    await quitarPuestoConPantalla(page, clave);
  });

  test('si se sale mientras guarda, la respuesta no lo regresa ni le quita el foco', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Escribe en la base: solo en computadora.');
    await visit(page, NUEVO);
    await page.getByLabel('¿Cómo se llama el puesto?').fill(unico('Ventas', info));
    await tocar(page, 'Tu página', 'Editar el equipo');
    const { visto, soltar } = await detener(page);
    await page.getByRole('button', { name: 'Crear el puesto' }).click();
    await expect(page.locator('[data-guardar]')).toHaveText('Guardando…');
    await page.getByRole('navigation', { name: 'Dónde estás' }).getByRole('link', { name: 'Ajustes' }).click();
    await page.getByRole('button', { name: 'Salir sin guardar' }).click();
    await expect(page).toHaveURL(/\/panel\/ajustes$/);
    soltar();
    await expect(page.getByText('ya está entre tus puestos.', { exact: false })).toBeVisible();
    await page.waitForTimeout(700);
    await expect.soft(page).toHaveURL(/\/panel\/ajustes$/);
    await page.unrouteAll({ behavior: 'wait' });

    // Igual al guardar uno que existe y fallar: no se lleva el foco de la otra pantalla.
    await visit(page, paginaDe(visto.clave));
    await tocar(page, 'Tu página', 'Editar la galería');
    const sin = await detener(page, { sinInternet: true });
    await page.locator('[data-guardar]').click();
    await expect(page.locator('[data-guardar]')).toHaveText('Guardando…');
    await irA(page, NUEVO);
    await expect(page.getByRole('heading', { level: 1, name: 'Puesto nuevo' })).toBeVisible();
    await tocar(page, 'Tu página', 'Editar el equipo');
    const otro = page.getByLabel('¿Cómo se llama el puesto?');
    await otro.fill('Redes');
    await expect(page.locator('[data-guardar]')).toBeEnabled();
    sin.soltar();
    await page.waitForTimeout(700);
    await expect.soft(otro).toBeFocused();
    await page.unrouteAll({ behavior: 'wait' });

    // Y al quitar.
    await visit(page, '/panel/ajustes');
    await irA(page, paginaDe(visto.clave));
    await page.getByRole('button', { name: 'Quitar este puesto' }).click();
    const alQuitar = await detener(page);
    await page.getByRole('dialog').getByRole('button', { name: 'Sí, quitarlo' }).click();
    await expect.poll(() => alQuitar.visto.veces).toBe(1);
    await page.goBack();
    await expect(page).toHaveURL(/\/panel\/ajustes$/);
    alQuitar.soltar();
    await expect(page.getByText(/^Listo\. Quitamos el puesto de /)).toBeVisible();
    await page.waitForTimeout(700);
    await expect.soft(page).toHaveURL(/\/panel\/ajustes$/);
  });

  // La salida cuenta desde que la confirma: el guardado puede contestar antes de que cargue la otra pantalla.
  for (const como of ['un enlace', 'el buscador'] as const) {
    test(`si sale con ${como} y el guardado contesta antes de que cargue la otra pantalla, llega a la que pidió`, async ({ page }, info) => {
      test.skip(info.project.name !== 'computadora', 'Escribe en la base: solo en computadora.');
      await visit(page, NUEVO);
      await page.getByLabel('¿Cómo se llama el puesto?').fill(unico('Ventas', info));
      await tocar(page, 'Tu página', 'Editar el equipo');
      await page.waitForLoadState('networkidle'); // lo que el navegador pide por adelantado no cuenta
      const guardado = await detener(page);
      const otra = await detenerPantalla(page, '/panel/ajustes');
      await page.getByRole('button', { name: 'Crear el puesto' }).click();
      await expect(page.locator('[data-guardar]')).toHaveText('Guardando…');
      if (como === 'un enlace') await page.getByRole('navigation', { name: 'Dónde estás' }).getByRole('link', { name: 'Ajustes' }).click();
      else {
        await page.keyboard.press('Control+k');
        await page.getByRole('combobox').fill('Ajustes');
        await page.keyboard.press('Enter');
      }
      await page.getByRole('alertdialog', { name: '¿Salir sin guardar?' }).getByRole('button', { name: 'Salir sin guardar' }).click();
      await expect.poll(() => otra.visto.veces).toBeGreaterThan(0);
      guardado.soltar();
      await expect(page.getByText('ya está entre tus puestos.', { exact: false })).toBeVisible();
      await page.waitForTimeout(500);
      otra.soltar();
      await expect(page).toHaveURL(/\/panel\/(ajustes$|usuarios\?)/);
      await page.waitForTimeout(700);
      await expect.soft(page).toHaveURL(/\/panel\/ajustes$/);
      await page.unrouteAll({ behavior: 'wait' });
      await quitarPuestoConPantalla(page, guardado.visto.clave);
    });
  }

  test('sin internet: el error en su lugar, todo se queda y se puede reintentar; dos toques crean uno solo', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Escribe en la base: solo en computadora.');
    const nombre = unico('Ventas', info);
    await visit(page, NUEVO);
    const campo = page.getByLabel('¿Cómo se llama el puesto?');
    const guardar = page.locator('[data-guardar]');
    const error = page.locator('main').getByRole('alert');
    await campo.fill(nombre);
    await tocar(page, 'Tu página', 'Editar el equipo');
    const sin = await detener(page, { sinInternet: true });
    sin.soltar();
    await guardar.click();
    await expect(error).toHaveText('No se pudo guardar. Revisa tu internet y vuelve a intentar.');
    expect((await error.boundingBox())!.y).toBeLessThan((await guardar.boundingBox())!.y);
    await expect(campo).toHaveValue(nombre);
    await expect(page.getByRole('switch', { name: 'Editar el equipo' })).toBeChecked();
    await expect(guardar).toHaveText('Crear el puesto');
    await expect(guardar).toBeFocused();
    await page.unrouteAll({ behavior: 'wait' });

    const { visto, soltar } = await detener(page);
    await guardar.evaluate((b: HTMLButtonElement) => {
      b.click();
      b.click();
    });
    await expect(guardar).toHaveText('Guardando…');
    await expect(error).toHaveCount(0);
    soltar();
    await expect(page.getByText(`Listo. «${nombre}» ya está entre tus puestos.`)).toBeVisible();
    expect(visto.veces).toBe(1);
    await page.unrouteAll({ behavior: 'wait' });
    await quitarPuestoConPantalla(page, visto.clave);
  });

  test('si el panel se relee y otra persona lo cambió: sin cambios míos, lo nuevo; con cambios, no se pierden', async ({ page, context }, info) => {
    test.skip(info.project.name !== 'computadora', 'Escribe en la base: solo en computadora.');
    const clave = await crearPuestoConPantalla(page, unico('Ventas', info), [{ grupo: 'Alumnas', permiso: 'Ver a las alumnas' }]);
    await visit(page, paginaDe(clave));
    const otra = await context.newPage();
    const guardaLaOtra = async (permiso: string) => {
      await visit(otra, paginaDe(clave));
      await tocar(otra, 'Alumnas', permiso);
      await otra.locator('[data-guardar]').click();
      await expect(otra).toHaveURL(PUESTOS_RE);
    };
    await guardaLaOtra('Dar de alta a una alumna');
    await releer(page);
    await expect(page.getByRole('switch', { name: 'Dar de alta a una alumna' })).toBeChecked();
    await expect(page.locator('[data-guardar]')).toHaveText('Cambia algo primero');

    await tocar(page, 'Alumnas', 'Corregir sus datos');
    await guardaLaOtra('Cobrar y dar un paquete');
    const releido = page.waitForResponse((r) => r.url().includes(paginaDe(clave)) && r.request().method() === 'GET');
    await releer(page);
    await (await releido).finished();
    await page.waitForTimeout(300);
    await expect(page.getByRole('switch', { name: 'Corregir sus datos' })).toBeChecked();
    await expect(page.getByRole('switch', { name: 'Cobrar y dar un paquete' })).not.toBeChecked();
    await expect(page.locator('[data-guardar]')).toHaveText('Guardar');

    // La otra guarda una vez más y esta choca: se queda lo último, no lo que trajo la relectura.
    await guardaLaOtra('Dar un paquete de cortesía');
    await page.locator('[data-guardar]').click();
    await expect(page.locator('main').getByRole('alert')).toHaveText('Alguien cambió esto mientras lo veías.');
    await expect(page.locator('[data-guardar]')).toHaveText('Cambia algo primero');
    await expect(page.getByRole('switch', { name: 'Dar un paquete de cortesía' })).toBeChecked();
    await otra.close();
    await quitarPuestoConPantalla(page, clave);
  });

  test('dos personas a la vez: lo nuevo a la vista y un puesto que ya no existe', async ({ page, context }, info) => {
    test.skip(info.project.name !== 'computadora', 'Escribe en la base: solo en computadora.');
    const nombre = unico('Ventas', info);
    const clave = await crearPuestoConPantalla(page, nombre, [{ grupo: 'Alumnas', permiso: 'Ver a las alumnas' }]);
    const pagina = paginaDe(clave);
    const otra = await context.newPage();
    await visit(page, pagina);
    await visit(otra, pagina);

    // La otra guarda primero.
    await tocar(otra, 'Alumnas', 'Dar de alta a una alumna');
    await otra.locator('[data-guardar]').click();
    await expect(otra).toHaveURL(PUESTOS_RE);

    // Esta guarda sobre lo que leyó: «Alguien cambió esto mientras lo veías.» y lo nuevo a la vista.
    await tocar(page, 'Alumnas', 'Corregir sus datos');
    await page.locator('[data-guardar]').click();
    await expect(page.locator('main').getByRole('alert')).toHaveText('Alguien cambió esto mientras lo veías.');
    await expect(page.getByRole('switch', { name: 'Dar de alta a una alumna' })).toBeChecked();
    await expect(page.getByRole('switch', { name: 'Corregir sus datos' })).not.toBeChecked();
    await expect(page.locator('[data-guardar]')).toHaveText('Cambia algo primero');
    // El error va solo: toma el lugar de «Vale para quien invites después…».
    await expect(page.getByText('Vale para quien invites después', { exact: false })).toHaveCount(0);

    // La otra lo quita; esta intenta guardar.
    await visit(otra, pagina);
    await otra.getByRole('button', { name: 'Quitar este puesto' }).click();
    await otra.getByRole('dialog').getByRole('button', { name: 'Sí, quitarlo' }).click();
    await expect(otra).toHaveURL(PUESTOS_RE);
    await otra.close();
    await tocar(page, 'Alumnas', 'Corregir sus datos');
    await page.locator('[data-guardar]').click();
    await expect(page.locator('main').getByRole('alert')).toHaveText('Ese puesto ya no existe.');
    await expect(page.locator('[data-guardar]')).toHaveText('Guardar');
    await expect(page.locator('[data-guardar]')).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Quitar este puesto' })).toHaveCount(0);
    // Se queda lo que prendió.
    await expect(page.getByRole('switch', { name: 'Corregir sus datos' })).toBeChecked();
  });

  test('quitar uno que otra persona ya quitó: lo dice la hoja y, al cerrarla, la página', async ({ page, context }, info) => {
    test.skip(info.project.name !== 'computadora', 'Escribe en la base: solo en computadora.');
    const clave = await crearPuestoConPantalla(page, unico('Ventas', info), [{ grupo: 'Alumnas', permiso: 'Ver a las alumnas' }]);
    await visit(page, paginaDe(clave));
    const otra = await context.newPage();
    await quitarPuestoConPantalla(otra, clave);
    await otra.close();
    await page.getByRole('button', { name: 'Quitar este puesto' }).click();
    const hoja = page.getByRole('dialog');
    await hoja.getByRole('button', { name: 'Sí, quitarlo' }).click();
    await expect(hoja.getByRole('alert')).toHaveText('Ese puesto ya no existe.');
    await expect(hoja.getByText('Lo puedes volver a crear cuando quieras.')).toHaveCount(0);
    await expect(hoja.getByRole('button', { name: 'Sí, quitarlo' })).toBeDisabled();
    await hoja.getByRole('button', { name: 'No, dejarlo' }).click();
    await expect(hoja).toBeHidden();
    await expect(page.locator('main').getByRole('alert')).toHaveText('Ese puesto ya no existe.');
    await expect(page.locator('[data-guardar]')).toBeDisabled();
  });
});

test.describe('con la coach', () => {
  test.use({ storageState: COACH });

  test('sin cuentas.gestionar, la página del puesto es «sin acceso»', async ({ page }) => {
    for (const ruta of [NUEVO, paginaDe('recepcion')]) {
      await visit(page, ruta);
      await expect(page.getByText('Esta parte no está en tu cuenta')).toBeVisible();
    }
  });
});

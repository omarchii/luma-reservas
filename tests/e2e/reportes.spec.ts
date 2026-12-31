import { expect, test, type Page } from '@playwright/test';
import { COACH, DUENA, datosAlumnas, deslizarParaRegresar, ready, reload, revisarAccesibilidad, visit } from './helpers';
import { detener, pararReloj, senal } from './senal-comun';

// Reportes › Clases, la página de verdad (con lo que haya en la base) y sus piezas en el muestrario, con los números del dibujo.
test.skip(!!process.env.CAPTURAS, 'Las fotos van en capturas-reportes.spec.ts');

const CLASES = '/panel/reportes/clases';
const muestra = (estado: string) => `/panel/muestrario/reportes?parte=clases&estado=${estado}`;
/** El botón del periodo: el que abre su hoja. El de la portada, «Bajar todo», no: puede seguir a la vista al salir de ella. */
const periodo = (page: Page) => page.locator('main header button[aria-haspopup="dialog"]').filter({ hasNotText: 'Bajar todo' });
const hoja = (page: Page) => page.getByRole('dialog');

test.describe('con Gerencia', () => {
  test.use({ storageState: DUENA });

  test('escoger el periodo cambia la dirección, y Atrás regresa al de antes', async ({ page }) => {
    await visit(page, CLASES);
    await expect(page.getByRole('heading', { level: 1, name: 'Clases' })).toBeVisible();
    await expect(periodo(page)).toHaveText('Este mes');

    await periodo(page).click();
    await expect(hoja(page).getByRole('button', { name: /^Este mes/ })).toHaveAttribute('aria-pressed', 'true');
    await hoja(page).getByRole('button', { name: /^Esta semana/ }).click();
    await expect(page).toHaveURL(/\/clases\?semana=\d{4}-\d{2}-\d{2}$/);
    await expect(periodo(page)).toHaveText('Esta semana');
    await expect(hoja(page)).toHaveCount(0);

    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`${CLASES}$`));
    await expect(periodo(page)).toHaveText('Este mes');

    // El mismo que ya se ve: solo se cierra.
    await periodo(page).click();
    await hoja(page).getByRole('button', { name: /^Este mes/ }).click();
    await expect(hoja(page)).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`${CLASES}$`));
  });

  test('dos fechas: hasta hoy y de un año o menos', async ({ page }) => {
    await visit(page, CLASES);
    await periodo(page).click();
    await hoja(page).getByRole('button', { name: /^Otras fechas/ }).click();
    const [del, al] = [hoja(page).getByLabel('Del', { exact: true }), hoja(page).getByLabel('Al', { exact: true })];
    const hoy = (await al.getAttribute('max'))!;
    const hace = (dias: number) => new Date(Date.parse(`${hoy}T12:00:00Z`) - dias * 86_400_000).toISOString().slice(0, 10);
    await expect(hoja(page).getByRole('button', { name: 'Escoge los dos días' })).toBeDisabled();

    await al.fill(hace(-1)); // mañana no entra
    await expect(al).toHaveValue('');
    await al.fill(hoy);
    await del.fill(hace(366));
    await expect(hoja(page).getByRole('alert')).toHaveText('Escoge un año o menos.');
    await expect(hoja(page).getByRole('button', { name: 'Ver estas fechas' })).toBeDisabled();

    await del.fill(hace(9));
    await expect(hoja(page).getByRole('alert')).toHaveCount(0);
    await hoja(page).getByRole('button', { name: /^Ver del / }).click();
    await expect(page).toHaveURL(new RegExp(`\\?desde=${hace(9)}&hasta=${hoy}$`));
    await expect(periodo(page)).toHaveText(/^\d{1,2} [a-z]{3}( \d{4})? a |^\d{1,2} a /);
  });

  test('sin calendario del aparato, la fecha se teclea: a medio año no borra la otra, y vale al salir o con Enter', async ({ page }) => {
    await page.addInitScript(() => {
      HTMLInputElement.prototype.showPicker = () => {
        throw new DOMException('Sin calendario', 'NotAllowedError');
      };
    });
    await visit(page, CLASES);
    await periodo(page).click();
    await hoja(page).getByRole('button', { name: /^Otras fechas/ }).click();
    const [del, al] = ['Del', 'Al'].map((n) => hoja(page).getByLabel(n, { exact: true }));
    // Día y mes iguales: el campo los pide en el orden del idioma del navegador, y así da lo mismo.
    const ano = Number((await al.getAttribute('max'))!.slice(0, 4)) - 1;
    const dia = (n: number, a = ano) => `${a}-${String(n).padStart(2, '0')}-${String(n).padStart(2, '0')}`;
    const tecleado = (n: number, a = ano) => `${String(n).padStart(2, '0').repeat(2)}${a}`;

    await hoja(page).getByRole('button', { name: /^Del\. Elegir/ }).click();
    await expect(del).toBeFocused();
    await del.pressSequentially(tecleado(3));
    await expect(del).toHaveValue(dia(3));
    await hoja(page).getByRole('button', { name: /^Al\. Elegir/ }).click();
    await expect(al).toBeFocused();
    await al.pressSequentially(tecleado(5));
    await expect(al).toHaveValue(dia(5));
    await expect(del).toHaveValue(dia(3));
    await al.press('Enter');
    await expect(del).toHaveValue(dia(3));
    const ver = hoja(page).getByRole('button', { name: /^Ver del / });
    await expect(ver).toBeEnabled();

    // Una que no ha llegado no se queda; una anterior a «Del» sí, y vacía la otra al salir, no antes.
    await al.fill(dia(12, ano + 2));
    await expect(hoja(page).getByRole('button', { name: 'Escoge los dos días' })).toBeDisabled();
    await al.press('Enter');
    await expect(al).toHaveValue(dia(5));
    await al.fill(dia(2));
    await expect(del).toHaveValue(dia(3));
    await al.blur();
    await expect(del).toHaveValue('');
    await del.focus(); // entra a su primera parte
    await del.pressSequentially(tecleado(1));
    await ver.click(); // sin salir antes del campo
    await expect(page).toHaveURL(new RegExp(`\\?desde=${dia(1)}&hasta=${dia(2)}$`));
  });

  test('con teclado: el foco entra a cada paso, y Escape cierra y lo regresa al botón', async ({ page }) => {
    const paso = (nombre: string) => hoja(page).getByRole('group', { name: nombre, exact: true });
    await visit(page, CLASES);
    await periodo(page).focus();
    await page.keyboard.press('Enter');
    await hoja(page).getByRole('button', { name: /^Otras fechas/ }).press('Enter');
    await expect(paso('Otras fechas')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(hoja(page)).toHaveCount(0);
    await expect(periodo(page)).toBeFocused();
    await expect(page).toHaveURL(new RegExp(`${CLASES}$`));

    await visit(page, muestra('p5-lista')); // abre ya en la lista, con «Otro mes»
    await hoja(page).getByRole('button', { name: /^Otro mes/ }).press('Enter');
    await expect(paso('Otro mes')).toBeFocused();
  });

  test('Atrás y Adelante varias veces seguidas: el botón no se queda con el periodo que no es', async ({ page }) => {
    await visit(page, CLASES);
    await ponerPeriodo(page, 'Esta semana');
    await ponerPeriodo(page, 'Este mes');
    for (let i = 0; i < 4; i++) {
      await page.goBack();
      await llego(page, 'Esta semana');
      await page.goForward();
      await llego(page, 'Este mes');
    }
  });

  // Atrás va periodo por periodo; la ✕ y el gesto salen a la pantalla de donde se vino (D-56).
  const equis = (page: Page) => page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' });
  /** El botón dice el pedido desde el toque: ya llegó cuando, además, no espera nada. */
  const llego = async (page: Page, nombre: string | RegExp) => {
    await expect(periodo(page)).toHaveText(nombre);
    await expect(periodo(page)).not.toHaveAttribute('aria-busy');
  };
  const ponerPeriodo = async (page: Page, nombre: 'Esta semana' | 'Este mes') => {
    await periodo(page).click();
    await hoja(page).getByRole('button', { name: new RegExp(`^${nombre}`) }).click();
    await expect(hoja(page)).toHaveCount(0);
    await llego(page, nombre);
  };
  const enLaPortada = async (page: Page) => {
    await expect(page.getByRole('heading', { level: 1, name: 'Reportes' })).toBeVisible();
    await page.waitForTimeout(500); // que no siga de largo
    await expect(page).toHaveURL(/\/panel\/reportes$/);
  };
  /** De Ajustes a la portada, con los toques de la persona: así se sabe si se regresó de verdad (detrás de ella está Ajustes). */
  const aLaPortada = async (page: Page) => {
    await visit(page, '/panel/ajustes');
    await page.getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name: /^Más/ }).click();
    await page.getByRole('navigation', { name: 'Más secciones' }).getByRole('link', { name: 'Reportes' }).click();
    await enLaPortada(page);
  };
  const detrasAjustes = async (page: Page) => {
    await page.goBack();
    await expect(page).toHaveURL(/\/panel\/ajustes$/);
  };
  for (const [como, regresar] of [['la ✕', (page: Page) => equis(page).click()], ['el gesto', deslizarParaRegresar]] as const) {
    test(`tras dos cambios de periodo, ${como} sale a la portada, no al periodo anterior`, async ({ page }, info) => {
      test.skip(info.project.name !== 'telefono', 'La ✕ y el gesto son del teléfono.');
      await aLaPortada(page);
      await page.locator('#portada-clases').click();
      await ponerPeriodo(page, 'Esta semana');
      await ponerPeriodo(page, 'Este mes');
      await regresar(page);
      await enLaPortada(page);
      await detrasAjustes(page);
      await page.goForward();
      await enLaPortada(page);

      // Paquetes llega de la portada; con Atrás, Adelante y una recarga a medio camino.
      await page.locator('#portada-paquetes').click();
      await expect(page.getByRole('heading', { level: 1, name: 'Paquetes' })).toBeVisible();
      await ponerPeriodo(page, 'Esta semana');
      await ponerPeriodo(page, 'Este mes');
      await page.goBack();
      await llego(page, 'Esta semana');
      await page.goForward();
      await llego(page, 'Este mes');
      await page.goBack();
      await llego(page, 'Esta semana');
      await reload(page);
      await regresar(page);
      await enLaPortada(page);
      await detrasAjustes(page);
    });
  }

  test('con una liga directa, la ✕ va a la portada aunque se cambie el periodo; dos toques seguidos no se la saltan', async ({ page }, info) => {
    test.skip(info.project.name !== 'telefono', 'La ✕ es del teléfono.');
    await visit(page, `${CLASES}?semana=2026-01-05`);
    await ponerPeriodo(page, 'Este mes');
    await equis(page).click();
    await enLaPortada(page);
    await aLaPortada(page);
    await page.locator('#portada-clases').click();
    await ponerPeriodo(page, 'Esta semana');
    await equis(page).evaluate((b: HTMLElement) => (b.click(), b.click()));
    await enLaPortada(page);
    await detrasAjustes(page);
  });

  test('escoger un periodo cuando la ✕ ya va de salida: la ✕ sigue sirviendo, a media espera y cuando ya llegó', async ({ page }, info) => {
    test.skip(info.project.name !== 'telefono', 'La ✕ es del teléfono.');
    const AJUSTES = /\/panel\/ajustes$/;
    // De Ajustes, que no tiene pantalla de cargando: mientras llega, lo de antes sigue a la vista y se puede tocar.
    const saliendo = async () => {
      await visit(page, '/panel/ajustes');
      await page.evaluate((a) => (window as unknown as { next: { router: { push(a: string): void } } }).next.router.push(a), CLASES);
      await expect(periodo(page)).toHaveText('Este mes');
      await reload(page); // Ajustes ya no está guardado: la ✕ lo pide
      const ajustes = await detener(page, '', '/panel/ajustes');
      await equis(page).click();
      await expect(page).toHaveURL(AJUSTES);
      await ajustes.llego();
      return ajustes;
    };
    const enAjustes = async () => {
      await expect(page).toHaveURL(AJUSTES);
      await expect(page.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeVisible();
    };

    let ajustes = await saliendo();
    await ponerPeriodo(page, 'Esta semana');
    await expect(page).toHaveURL(/\/clases\?semana=/);
    await ajustes.soltar();
    await equis(page).click();
    await enAjustes();

    ajustes = await saliendo();
    const semana = await detener(page, 'semana=');
    await periodo(page).click();
    await hoja(page).getByRole('button', { name: /^Esta semana/ }).click();
    await semana.llego();
    await equis(page).click();
    await ajustes.soltar();
    await enAjustes();
    await semana.soltar();
    await page.waitForTimeout(500); // que lo soltado no llegue de todos modos
    await enAjustes();
  });

  test('si no carga, lo dice y se puede intentar de nuevo; Atrás regresa al periodo que sí cargó', async ({ page }) => {
    const error = page.getByText('No pudimos cargar los reportes');
    await visit(page, CLASES);
    // Sin volver a cargar la página, como al escoger un periodo.
    await page.evaluate((a) => (window as unknown as { next: { router: { push(a: string): void } } }).next.router.push(a), `${CLASES}?fallar=pagina`);
    await expect(error).toBeVisible();
    const otraVez = page.waitForRequest((r) => r.url().includes('fallar=pagina') && r.url().includes('_rsc'));
    await page.getByRole('button', { name: 'Intentar de nuevo' }).click();
    await otraVez;
    await expect(error).toBeVisible();
    await page.goBack();
    await expect(error).toHaveCount(0);
    await expect(periodo(page)).toHaveText('Este mes');
  });

  test.describe('la señal al escoger un periodo', () => {
    const escoger = async (page: Page, nombre: 'Esta semana' | 'Este mes') => {
      await periodo(page).click();
      await hoja(page).getByRole('button', { name: new RegExp(`^${nombre}`) }).click();
    };
    /** Con «Otras fechas»: ayer y hoy. */
    const escogerFechas = async (page: Page) => {
      await periodo(page).click();
      await hoja(page).getByRole('button', { name: /^Otras fechas/ }).click();
      const [del, al] = [hoja(page).getByLabel('Del', { exact: true }), hoja(page).getByLabel('Al', { exact: true })];
      const hoy = (await al.getAttribute('max'))!;
      await al.fill(hoy);
      await del.fill(new Date(Date.parse(`${hoy}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10));
      await hoja(page).getByRole('button', { name: /^Ver del / }).click();
    };
    const FECHAS = /^\d{1,2}.* a \d{1,2} /;
    const renglon = (page: Page) => page.locator('main header h1 + p');
    test.beforeEach(({ page }) => page.clock.install());

    test('si contesta antes de 300 ms, solo cambia el botón', async ({ page }) => {
      await visit(page, CLASES);
      const [servidor, s] = [await detener(page, 'semana='), senal(page)];
      const antes = await renglon(page).innerText();
      await periodo(page).click();
      await expect(hoja(page)).toBeVisible();
      await pararReloj(page);
      await hoja(page).getByRole('button', { name: /^Esta semana/ }).click();
      await servidor.llego();
      await page.clock.runFor(299);
      await s.quieta('Esta semana');
      await expect(s.boton).toHaveAttribute('aria-busy', 'true');
      await expect(s.contenido).toHaveAttribute('aria-busy', 'true');
      await expect(renglon(page)).toHaveText(antes);
      await servidor.soltar();
      await expect(page).toHaveURL(/\?semana=/);
      await expect(s.boton).not.toHaveAttribute('aria-busy');
      await page.clock.runFor(11_000);
      await s.quieta('Esta semana');
      await expect(s.tardando).toHaveCount(0);
      await expect(s.boton).not.toHaveAttribute('aria-busy');
    });

    test('a los 300 ms, la rueda y lo de antes atenuado; a los 10 s, «Está tardando…»; el botón no cambia de ancho', async ({ page }) => {
      await visit(page, CLASES);
      const [servidor, s] = [await detener(page, 'semana='), senal(page)];
      const antes = await renglon(page).innerText();
      await periodo(page).click();
      await expect(hoja(page)).toBeVisible();
      await pararReloj(page);
      await hoja(page).getByRole('button', { name: /^Esta semana/ }).click();
      await servidor.llego();
      const caja = async () => ({ boton: await s.boton.boundingBox(), abajo: await s.contenido.boundingBox() });
      await s.quieta('Esta semana');
      const recien = await caja();
      await page.clock.runFor(300);
      await s.tarde('Esta semana');
      await expect(s.calendario).toHaveCount(0);
      await expect(s.estado).toHaveText('Cargando…');
      await expect(page.getByText('Cargando los reportes…')).toHaveCount(0); // ni los huesos
      await expect(renglon(page)).toHaveText(antes);
      await expect(hoja(page)).toHaveCount(0);
      expect(await caja()).toEqual(recien);
      await page.clock.runFor(9_699);
      await expect(s.tardando).toHaveCount(0);
      await page.clock.runFor(1);
      await expect(s.tardando).toBeVisible();
      await expect(s.estado).toHaveText('Está tardando…'); // la misma región, no otra
      await expect(s.contenido).toHaveCSS('opacity', '0.5');
      expect(await caja()).toEqual(recien);
      await servidor.soltar();
      await expect(page).toHaveURL(/\?semana=/);
      await s.quieta('Esta semana');
      await expect(s.tardando).toHaveCount(0);
      await expect(s.estado).toHaveText('');
    });

    /** «Esta semana» llega a la mitad: el reporte, cuando la prueba dice (`page.route` no sabe contestar así). */
    const aPedazos = (page: Page) =>
      page.addInitScript(() => {
        const pide = window.fetch;
        window.fetch = async (...a) => {
          const r = await pide(...a);
          if (!new URL(a[0] instanceof Request ? a[0].url : a[0], location.href).search.includes('semana=')) return r;
          const todo = await r.text();
          const corte = todo.search(/reporte-entra flex flex-col gap-6|Todavía no hay clases dadas/);
          const letras = new TextEncoder();
          const cuerpo = new ReadableStream({
            async start(c) {
              c.enqueue(letras.encode(todo.slice(0, corte)));
              document.documentElement.dataset.mitad = String(corte > 0);
              await new Promise((ok) => window.addEventListener('prueba:lo-demas', ok, { once: true }));
              c.enqueue(letras.encode(todo.slice(corte)));
              c.close();
            },
          });
          return Object.defineProperty(new Response(cuerpo, r), 'url', { value: r.url });
        };
      });

    // Paquetes manda la cabeza primero y sus huesos mientras lee (su `Suspense`); Clases, que ya no, tiene los de `loading.tsx`.
    for (const parte of ['clases', 'paquetes'])
      test(`si la respuesta de ${parte} llega a pedazos, lo de antes se queda hasta que llega el reporte: nunca los huesos`, async ({ page }) => {
        await aPedazos(page);
        await visit(page, `/panel/reportes/${parte}`);
        const s = senal(page);
        const antes = await renglon(page).innerText();
        await escoger(page, 'Esta semana');
        await expect(page.locator('html')).toHaveAttribute('data-mitad', 'true');
        await s.tarde('Esta semana');
        await page.clock.runFor(1_000);
        await expect(page.getByText('Cargando los reportes…')).toHaveCount(0);
        await expect(renglon(page)).toHaveText(antes);
        await page.evaluate(() => window.dispatchEvent(new Event('prueba:lo-demas')));
        await s.quieta('Esta semana');
        await expect(s.boton).not.toHaveAttribute('aria-busy');
      });

    test('con la respuesta a la mitad, escoger el que ya se veía también la suelta', async ({ page }) => {
      await aPedazos(page);
      await visit(page, CLASES);
      const s = senal(page);
      await escoger(page, 'Esta semana');
      await expect(page.locator('html')).toHaveAttribute('data-mitad', 'true');
      await s.tarde('Esta semana');
      await escoger(page, 'Este mes');
      await s.quieta('Este mes');
      await page.evaluate(() => window.dispatchEvent(new Event('prueba:lo-demas')));
      await page.waitForTimeout(500); // que lo soltado no llegue de todos modos
      await s.quieta('Este mes');
      await expect(s.boton).not.toHaveAttribute('aria-busy');
      await expect(page).toHaveURL(new RegExp(`${CLASES}$`));
    });

    test('escoger otro a media espera cambia de rumbo: gana el último que se pidió, aunque el otro conteste después', async ({ page }) => {
      await visit(page, CLASES);
      const [semana, fechas, s] = [await detener(page, 'semana='), await detener(page, 'desde='), senal(page)];
      await escoger(page, 'Esta semana');
      await semana.llego();
      await s.tarde('Esta semana');
      await periodo(page).click();
      await expect(hoja(page).getByRole('button', { name: /^Esta semana/ })).toHaveAttribute('aria-pressed', 'true');
      await expect(hoja(page).getByRole('button', { name: /^Este mes/ })).toHaveAttribute('aria-pressed', 'false');
      await page.keyboard.press('Escape');
      await expect(hoja(page)).toHaveCount(0);
      await escogerFechas(page);
      await fechas.llego();
      await s.tarde(FECHAS);
      await fechas.soltar();
      await expect(page).toHaveURL(/\?desde=/);
      await expect(s.boton).not.toHaveAttribute('aria-busy');
      const contesto = page.waitForEvent('requestfinished', { predicate: (r) => r.url().includes('semana=') }).catch(() => null);
      await semana.soltar();
      await Promise.race([contesto, page.waitForTimeout(500)]);
      await expect(s.boton).toHaveText(FECHAS);
      await expect(page).toHaveURL(/\?desde=/);
      // Lo que se soltó no dejó un paso en Atrás.
      await page.goBack();
      await s.quieta('Este mes');
      await expect(page).toHaveURL(new RegExp(`${CLASES}$`));
    });

    test('escoger el que ya se veía suelta la espera en el acto, sin pedir nada', async ({ page }) => {
      await visit(page, CLASES);
      const [semana, s] = [await detener(page, 'semana='), senal(page)];
      const antes = await renglon(page).innerText();
      await escoger(page, 'Esta semana');
      await semana.llego();
      await s.tarde('Esta semana');
      const pide: string[] = [];
      page.on('request', (r) => void (r.url().includes('/reportes/clases') && pide.push(r.url())));
      await escoger(page, 'Este mes');
      await s.quieta('Este mes');
      await expect(s.boton).not.toHaveAttribute('aria-busy');
      await semana.soltar();
      await page.waitForTimeout(500); // que lo soltado no llegue de todos modos
      await s.quieta('Este mes');
      await expect(renglon(page)).toHaveText(antes);
      await expect(page).toHaveURL(new RegExp(`${CLASES}$`));
      expect(pide).toEqual([]);
      // Y se puede volver a pedir el que se soltó.
      await escoger(page, 'Esta semana');
      await expect(page).toHaveURL(/\?semana=/);
      await s.quieta('Esta semana');
    });

    test('si el navegador devuelve la página como estaba (bfcache), lo pedido a medias se suelta', async ({ page }) => {
      await visit(page, CLASES);
      const [semana, s] = [await detener(page, 'semana='), senal(page)];
      await escoger(page, 'Esta semana');
      await semana.llego();
      await s.tarde('Esta semana');
      const vuelve = (persisted: boolean) => page.evaluate((p) => void window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: p })), persisted);
      await vuelve(false);
      await s.tarde('Esta semana');
      await vuelve(true);
      await s.quieta('Este mes');
      await expect(s.boton).not.toHaveAttribute('aria-busy');
      await expect(s.contenido).not.toHaveAttribute('aria-busy');
      await semana.soltar();
      await escoger(page, 'Esta semana'); // y se puede volver a pedir
      await expect(page).toHaveURL(/\?semana=/);
      await s.quieta('Esta semana');
    });

    test('Atrás y Adelante a media espera: el botón dice el que se ve', async ({ page }) => {
      await visit(page, CLASES);
      const s = senal(page);
      await escoger(page, 'Esta semana');
      await expect(page).toHaveURL(/\?semana=/);
      const fechas = await detener(page, 'desde=');
      await escogerFechas(page);
      await fechas.llego();
      await s.tarde(FECHAS);
      await page.goBack();
      await s.quieta('Este mes');
      await fechas.soltar();
      await page.waitForTimeout(500); // que lo soltado no llegue de todos modos
      await s.quieta('Este mes');
      await page.goForward();
      await s.quieta('Esta semana');
      await expect(page).toHaveURL(/\?semana=/);
      // Tras recargar, el de antes ya no está guardado: Atrás lo pide, con la misma señal.
      await reload(page);
      let suelta = () => {};
      const espera = new Promise<void>((ok) => (suelta = ok));
      await page.route((u) => u.pathname === CLASES && !u.search.includes('semana=') && u.searchParams.has('_rsc'), async (r) => (await espera, await r.continue()));
      await page.goBack();
      await s.tarde('Este mes');
      suelta();
      await s.quieta('Este mes');
      await expect(s.boton).not.toHaveAttribute('aria-busy');
    });

    test('la ✕ a media espera sale a la pantalla de donde se vino', async ({ page }, info) => {
      test.skip(info.project.name !== 'telefono', 'La ✕ es del teléfono.');
      await aLaPortada(page);
      await page.locator('#portada-clases').click();
      await ponerPeriodo(page, 'Esta semana');
      const fechas = await detener(page, 'desde=');
      await escogerFechas(page);
      await fechas.llego();
      await senal(page).tarde(FECHAS);
      await equis(page).click();
      await enLaPortada(page);
      await fechas.soltar();
      await enLaPortada(page);
      await detrasAjustes(page);
    });

    test('si falla, cae en la pantalla de error, y «Intentar de nuevo» vuelve a pedir ese periodo', async ({ page }) => {
      await visit(page, CLASES);
      let falla = true;
      await page.route(
        (u) => u.search.includes('semana=') && u.searchParams.has('_rsc'),
        (r) => r.continue(falla ? { url: r.request().url().replace('semana=', 'fallar=pagina&semana=') } : {}),
      );
      await escoger(page, 'Esta semana');
      await expect(page.getByText('No pudimos cargar los reportes')).toBeVisible();
      await expect(page).toHaveURL(/\/clases\?semana=\d{4}-\d{2}-\d{2}$/);
      falla = false;
      await page.getByRole('button', { name: 'Intentar de nuevo' }).click();
      await senal(page).quieta('Esta semana');
      await expect(page).toHaveURL(/\/clases\?semana=\d{4}-\d{2}-\d{2}$/);
    });

    test('con «reducir movimiento», lo mismo', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await visit(page, CLASES);
      const [semana, s] = [await detener(page, 'semana='), senal(page)];
      await escoger(page, 'Esta semana');
      await s.tarde('Esta semana');
      await semana.soltar();
      await s.quieta('Esta semana');
    });

    test('sin fallas de accesibilidad', async ({ page }) => {
      for (const estado of ['s-espera', 's-tarda']) {
        await visit(page, muestra(estado));
        await revisarAccesibilidad(page, undefined, ['.se-atenua']); // lo atenuado no se mide de contraste, como en Alumnas
      }
    });
  });

  test('la rejilla con teclado y con el ratón', async ({ page }, info) => {
    await visit(page, muestra('clases'));
    const rejilla = page.getByRole('grid', { name: 'Ocupación por día y hora' });
    const detalle = page.getByText(/· 2 clases ·/);
    await expect(detalle).toHaveText('100 % · 10 de 10 · 2 clases · Mary Tere · sin faltas');
    await rejilla.getByRole('button', { name: /^Lunes, 8:00 AM/ }).focus();
    await page.keyboard.press('ArrowDown');
    await expect(rejilla.getByRole('button', { name: /^Lunes, 9:00 AM/ })).toBeFocused();
    await expect(detalle).toHaveText('90 % · 9 de 10 · 2 clases · Mary Tere · 1 falta');
    await page.keyboard.press('End');
    await expect(rejilla.getByRole('button', { name: /^Sábado, 9:00 AM/ })).toBeFocused();
    if (info.project.name === 'computadora') await rejilla.getByRole('button', { name: /^Jueves, 10:00 AM/ }).hover();
    else await rejilla.getByRole('button', { name: /^Jueves, 10:00 AM/ }).tap();
    await expect(detalle).toHaveText('40 % · 4 de 10 · 2 clases · Ross · 1 falta');
  });

  test('de 600 a 767 px, los aros de Ocupación y Reservado van arriba de su texto; desde 768, a un lado; siempre a la misma altura', async ({ page }) => {
    const numeros = page.getByRole('region', { name: 'Los números del periodo' });
    await visit(page, muestra('clases'));
    for (const [ancho, arriba] of [[600, true], [767, true], [768, false]] as const) {
      await page.setViewportSize({ width: ancho, height: 900 });
      // Los cuatro en el mismo instante: la página entra subiendo unos px.
      const [ocu, res] = await numeros.getByText(/^(Ocupación|Reservado)$/).evaluateAll((els) =>
        els.map((el) => [el.parentElement!.previousElementSibling!, el].map((x) => x.getBoundingClientRect().toJSON() as DOMRect)),
      );
      for (const [cual, [a, t]] of [['Ocupación', ocu], ['Reservado', res]] as const) {
        expect.soft(a.bottom <= t.top, `${cual} arriba, a ${ancho}`).toBe(arriba);
        expect.soft(a.right <= t.left, `${cual} a un lado, a ${ancho}`).toBe(!arriba);
      }
      // Aunque el texto de Ocupación lleve un renglón más, la comparación.
      expect.soft(res[0].top, `los aros a la misma altura, a ${ancho}`).toBeCloseTo(ocu[0].top, 0);
    }
  });

  test('desde 600 px, los números empiezan a la misma altura y sus líneas cubren el alto de su renglón, con y sin comparación', async ({ page }) => {
    const numeros = page.getByRole('region', { name: 'Los números del periodo' });
    for (const estado of ['clases', 'clases-nuevo']) {
      await visit(page, muestra(estado));
      for (const [ancho, enFila] of [[600, 2], [768, 2], [1024, 2], [1280, 4], [1440, 4]] as const) {
        await page.setViewportSize({ width: ancho, height: 900 });
        const cajas = await numeros.locator('> div > div').evaluateAll((els) =>
          els.map((el) => {
            const [caja, primero] = [el, el.firstElementChild!].map((x) => x.getBoundingClientRect());
            // La cifra de los dos sin aro va justo bajo su rótulo.
            return { arriba: caja.top, abajo: caja.bottom, primero: primero.top, cifra: el.children[1]?.getBoundingClientRect().top };
          }),
        );
        expect(cajas).toHaveLength(4);
        for (let i = 0; i < 4; i += enFila) {
          const renglon = cajas.slice(i, i + enFila);
          for (const c of renglon) {
            expect.soft(Math.abs(c.arriba - renglon[0].arriba), `${estado} a ${ancho}: la línea empieza con su renglón`).toBeLessThanOrEqual(1);
            expect.soft(Math.abs(c.abajo - renglon[0].abajo), `${estado} a ${ancho}: la línea termina con su renglón`).toBeLessThanOrEqual(1);
          }
        }
        const [ocu, res, faltas, tarde] = cajas.map((c) => c.primero);
        expect.soft(Math.abs(cajas[2].cifra! - cajas[3].cifra!), `${estado} a ${ancho}: las cifras de «Faltas» y «Cancelaron tarde»`).toBeLessThanOrEqual(1);
        expect.soft(Math.abs(ocu - res), `${estado} a ${ancho}: los aros`).toBeLessThanOrEqual(1);
        expect.soft(Math.abs(faltas - tarde), `${estado} a ${ancho}: «Faltas» y «Cancelaron tarde»`).toBeLessThanOrEqual(1);
      }
    }
  });

  test('la coach abierta sale cerrada en el periodo nuevo, aunque también haya dado clases en él', async ({ page }) => {
    const dia = (atras: number) => new Date(Date.parse(`${datosAlumnas().hoy}T12:00:00Z`) - atras * 86_400_000).toISOString().slice(0, 10);
    await visit(page, `${CLASES}?desde=${dia(60)}&hasta=${dia(1)}`);
    const coaches = page.getByRole('region', { name: 'Por coach' }).locator('button[aria-expanded]');
    const nombre = await coaches.first().locator('b').last().innerText();
    await coaches.first().click();
    await expect(page.getByRole('table', { name: `Las horas de ${nombre}` })).toBeVisible();

    // Un día más: tiene las mismas clases y las mismas coaches.
    await periodo(page).click();
    await hoja(page).getByRole('button', { name: /^Otras fechas/ }).click();
    await hoja(page).getByLabel('Del', { exact: true }).fill(dia(61));
    await hoja(page).getByLabel('Al', { exact: true }).fill(dia(1));
    await hoja(page).getByRole('button', { name: /^Ver del / }).click();
    await expect(page).toHaveURL(new RegExp(`desde=${dia(61)}&hasta=${dia(1)}$`));
    await expect(periodo(page)).not.toHaveAttribute('aria-busy');
    await expect(coaches.filter({ hasText: nombre }).first()).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('table', { name: /^Las horas de / })).toHaveCount(0);
  });

  test('una coach a la vez, y las siete que repiten', async ({ page }) => {
    await visit(page, muestra('per-feb'));
    await page.getByRole('button', { name: /Andy/ }).click();
    await expect(page.getByRole('table', { name: 'Las horas de Andy' })).toBeVisible();
    await page.getByRole('button', { name: /Ross/ }).click();
    await expect(page.getByRole('table', { name: 'Las horas de Ross' })).toBeVisible();
    await expect(page.getByRole('table', { name: 'Las horas de Andy' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Ver las 7' }).click();
    await expect(page.getByText('Elena Koh')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ver las 7' })).toHaveCount(0);
  });

  test('sin fallas de accesibilidad', async ({ page }) => {
    for (const estado of ['coach-abierta', 'p3', 'per', 'per-largo', 'p5-meses']) {
      await visit(page, muestra(estado));
      await revisarAccesibilidad(page);
    }
  });
});

test.describe('con Coach', () => {
  test.use({ storageState: COACH });
  test('sin el permiso de Reportes, no entra', async ({ page }) => {
    await page.goto(CLASES);
    await ready(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Esta parte no está en tu cuenta' })).toBeVisible();
  });
});

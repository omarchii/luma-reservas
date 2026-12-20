import { expect, test, type Browser, type BrowserContext, type Locator, type Page, type TestInfo } from '@playwright/test';
import { ALUMNA, ANCHOS, LINEA_ICONO, NUEVA_CEL, NUEVA_COMPU, NUNCA, abrirUnaClase, claseDeSofia, correoDe, elegirDia, escribirCodigo, esComputadora, iconoApp, pedirCodigo, ready, revisarAccesibilidad, visit } from './alumna-helpers';
import { IPHONE, IPHONE_18, IPHONE_27 } from './paginas-comun';

/** Elegir lugar: la hoja en celular, la columna derecha («Tu reserva») en computadora. */
const panel = (page: Page) => (esComputadora(page) ? page.getByRole('complementary', { name: 'Tu reserva' }) : page.getByRole('dialog'));

/**
 * Reserva hecha (D-23, punto 6): el boleto se inclina con el dedo o el cursor y la luz lo sigue. `giro` es cuánto gira en
 * 3D (0 derecho); `quieto` espera a que terminen la entrada y las transiciones.
 */
const giro = (inclina: Locator) => inclina.evaluate((e) => { const m = new DOMMatrix(getComputedStyle(e).transform); return Math.round((Math.abs(m.m13) + Math.abs(m.m23)) * 100); });
const quieto = (inclina: Locator) => expect.poll(() => inclina.evaluate((e) => e.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length)).toBe(0);
async function cursorEn(page: Page, inclina: Locator, fx: number, fy: number) {
  const c = (await inclina.boundingBox())!;
  await page.mouse.move(c.x + c.width * fx, c.y + c.height * fy);
}
/** Con el cursor encima se inclina y se prende la luz; al irse, regresa derecho y sin luz. */
async function seInclina(page: Page, inclina: Locator) {
  const luz = inclina.locator('.a-brillo');
  await quieto(inclina);
  expect(await giro(inclina), 'derecho al terminar de entrar').toBe(0);
  await cursorEn(page, inclina, 0.9, 0.1);
  await expect.poll(() => giro(inclina), 'inclinado hacia el cursor').toBeGreaterThan(5);
  await expect(luz).toHaveCSS('opacity', '1');
  await page.mouse.move(1, 1);
  await expect.poll(() => giro(inclina), 'derecho al irse').toBe(0);
  await expect(luz).toHaveCSS('opacity', '0');
}

test.describe('Elegir lugar', () => {
  test.use({ storageState: ALUMNA });

  // 4c, quinta página, grupo 21 (`h-fec-*`): en la columna, la fecha va en un renglón; completa si cabe y, si no, con el día
  // corto («Mié 16 de diciembre»). Se busca el miércoles de la tira (el nombre más largo) y se mide lo que se ve.
  // Va antes de «abre con el sugerido»: en lunes, el miércoles es el tercer día de la tira, la lista de espera llena todas sus
  // clases menos la primera, y esa la reserva Sofía en computadora; sin ninguna con lugar, aquí no habría «… Reservar».
  test('la fecha de la columna, en un renglón: completa si cabe; si no, con el día corto', async ({ page }) => {
    test.skip(!esComputadora(page), 'La columna es de computadora');
    await page.setViewportSize({ width: 1024, height: 768 });
    await visit(page, '/?vista=dia');
    const mie = page.getByRole('group', { name: 'Días' }).getByRole('button', { name: /miércoles/i }).first();
    await mie.click();
    await expect(page).toHaveURL(/dia=\d{4}-\d{2}-\d{2}/);
    const dia = new URL(page.url()).searchParams.get('dia')!;
    // La primera clase CON LUGAR del día («… Reservar»): la primera del día puede estar llena (de noche, la tira cambia de
    // miércoles) y entonces abre la lista de espera, no «Elige tu lugar».
    const liga = page.getByRole('main').getByRole('link', { name: /\. Reservar$/ }).first();
    await expect(page.getByRole('group', { name: 'Días' }).getByRole('button', { name: /miércoles/i }).first()).toHaveAttribute('aria-pressed', 'true');
    await visit(page, (await liga.getAttribute('href'))!);
    expect(dia).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const w of [1024, 1280, 1440]) {
      await page.setViewportSize({ width: w, height: 900 });
      // El texto que se ve de la fecha (el primer texto del renglón; la copia completa para medir va escondida).
      await expect(panel(page).getByRole('heading', { name: 'Elige tu lugar' })).toBeVisible();
      const m = await panel(page).evaluate((col) => {
        const forma = /^(Hoy · miércoles \d+|(Miércoles|Mié) \d+ de [a-z]+)$/i;
        const e = [...col.querySelectorAll('span')].find((x) => x.checkVisibility() && x.firstChild?.nodeType === 3 && forma.test(x.firstChild.textContent!.trim()))!;
        const r = document.createRange();
        r.selectNodeContents(e.firstChild!);
        const renglones = new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size;
        return { texto: e.firstChild!.textContent!, renglones, ancho: r.getBoundingClientRect().width, caja: e.clientWidth };
      });
      expect(m.renglones, `${w}: en un renglón («${m.texto}»)`).toBe(1);
      expect(m.ancho, `${w}: cabe en su columna («${m.texto}»)`).toBeLessThanOrEqual(m.caja + 0.5);
    }
  });

  test('abre con el sugerido; se elige otro y se reserva', async ({ page }) => {
    await visit(page, '/');
    // Cada ancho reserva un día distinto: Sofía no puede tener dos lugares en la misma clase.
    await abrirUnaClase(page, esComputadora(page) ? 2 : 1);
    const p = panel(page);
    await expect(p.getByRole('heading', { name: /Elige tu lugar/ })).toBeVisible();
    await expect(p.getByRole('group', { name: 'Elige tu reformer' }).getByRole('button', { pressed: true })).toHaveCount(1);
    // 4c (f-lug): en la hoja, sin la nota de llegar y cancelar (sale en «Reserva hecha»); en la columna de computadora cabe y
    // se queda. Bajo el botón, un renglón: lo que usa.
    await expect(p.getByText(/minutos? antes\.|Llega puntual\./)).toHaveCount(esComputadora(page) ? 1 : 0);
    await expect(p.getByText(/^Usa (1 de tus \d+ clases|tu última clase)$|^Va con tu Ilimitado$/)).toBeVisible();
    await revisarAccesibilidad(page);
    const libre = p.getByRole('button', { name: /, libre$/ }).first();
    const n = (await libre.getAttribute('aria-label'))!.match(/Reformer (\d+)/)![1];
    await libre.click();
    await expect(p.getByRole('button', { name: `Reformer ${n}, el tuyo` })).toBeVisible();
    await p.getByRole('button', { name: `Reservar el lugar ${n}` }).click();
    await expect(page).toHaveURL(/\/clase\/[0-9a-f-]{36}\/hecha$/);
    // El cursor se queda donde estaba «Reservar»: lo quitamos de encima del boleto.
    await page.mouse.move(1, 1);
    // Detrás de la ventana, el horario como es (4c, `e-lib-hecha`): la columna derecha de 280 bajo 1200 y de 372 desde ahí.
    if (esComputadora(page)) {
      const columna = page.getByRole('complementary', { name: 'Tu día', includeHidden: true });
      await expect.poll(async () => (await columna.boundingBox())?.width).toBe(372);
      await page.setViewportSize({ width: 1100, height: 900 });
      await expect.poll(async () => (await columna.boundingBox())?.width).toBe(280);
      await page.setViewportSize({ width: 1440, height: 900 });
    }
    // C8 (horario-reservar-12): a 360 «Reformer N» y «Te quedan» se partían en dos renglones en el pie del boleto (columnas
    // de 84.7 px). Ahora cada columna mide al menos lo de su texto, también con «Reformer 10».
    if (!esComputadora(page)) {
      const pie = page.locator('dl').filter({ visible: true });
      await expect(pie).toContainText(`Reformer ${n}`);
      const renglones = () =>
        pie.evaluate((dl) =>
          [...dl.querySelectorAll('dt, dd')].filter((e) => {
            const r = document.createRange();
            r.selectNodeContents(e);
            return new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size > 1;
          }).map((e) => e.textContent),
        );
      // El boleto va en dos piezas a 20 de la orilla, con el talón rasgado y ladeado; nada se sale ni toca el botón.
      const boleto = page.getByRole('region', { name: 'Tu boleto' });
      const talon = boleto.locator('.a-rasga-b');
      const boton = page.getByRole('link', { name: 'Ver mis clases' });
      const enSuLugar = async (width: number, ancho: number) => {
        await expect.poll(() => boleto.evaluate((b) => (b as HTMLElement).offsetWidth), `el boleto a ${width}`).toBe(ancho);
        expect(await boton.evaluate((b) => (b as HTMLElement).offsetWidth), `el botón a ${width}`).toBe(ancho);
        // Ladeado 2 grados y 7 px abajo (`.b3-b` del dibujo), al terminar de cortarse.
        await expect.poll(() => talon.evaluate((t) => { const m = new DOMMatrix(getComputedStyle(t).transform); return [Math.round((Math.atan2(m.b, m.a) * 180) / Math.PI * 10) / 10, Math.round(m.f)]; })).toEqual([2, 7]);
        const t = (await talon.boundingBox())!;
        const b = (await boton.boundingBox())!;
        expect(t.x, `el talón a ${width}`).toBeGreaterThanOrEqual(0);
        expect(t.x + t.width, `el talón a ${width}`).toBeLessThanOrEqual(width);
        expect(t.y + t.height, `el talón y el botón a ${width}`).toBeLessThan(b.y);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `a lo ancho, a ${width}`).toBeLessThanOrEqual(0);
      };
      // Las dos piezas se inclinan juntas; en táctil la página se sigue desplazando. Inclinado hacia cada esquina, el
      // talón no se sale ni toca el botón.
      const inclina = boleto.locator('.a-inclina');
      await expect(inclina).toHaveCSS('touch-action', 'pan-y pinch-zoom');
      const inclinadoEnSuLugar = async (width: number) => {
        for (const [fx, fy] of [[0.95, 0.95], [0.05, 0.95], [0.95, 0.05], [0.05, 0.05]]) {
          await cursorEn(page, inclina, fx, fy);
          await expect.poll(() => giro(inclina), `inclinado hacia ${fx}, ${fy} a ${width}`).toBeGreaterThan(5);
          await quieto(inclina);
          const t = (await talon.boundingBox())!;
          const b = (await boton.boundingBox())!;
          expect(t.x, `el talón inclinado a ${width}`).toBeGreaterThanOrEqual(0);
          expect(t.x + t.width, `el talón inclinado a ${width}`).toBeLessThanOrEqual(width);
          // A 768, inclinado hacia arriba a la izquierda, la punta del talón llega 1.1 px debajo del borde del botón: el dibujo
          // hace lo mismo con sus valores (5° y 7°; medido en c-hecha-768: -1.1). Está reportado; aquí no puede pasar de eso.
          expect(t.y + t.height, `el talón inclinado y el botón a ${width}`).toBeLessThan(b.y + (width >= 600 ? 1.5 : 0));
          expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `inclinado, a lo ancho, a ${width}`).toBeLessThanOrEqual(0);
        }
        await page.mouse.move(1, 1);
      };
      for (const [width, ancho] of [[390, 350], [360, 320]]) {
        await page.setViewportSize({ width, height: 800 });
        expect(await renglones(), `a ${width}`).toEqual([]);
        await enSuLugar(width, ancho);
      }
      await seInclina(page, inclina);
      await inclinadoEnSuLugar(360);
      // Con «reducir movimiento» no se mece, no se inclina, no hay luz y no se corta: ya está rasgado.
      const antes = await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect(talon).toHaveCSS('animation-name', 'none');
      await expect(inclina).toHaveCSS('animation-name', 'none');
      await cursorEn(page, inclina, 0.9, 0.1);
      await expect(inclina).toHaveCSS('transform', 'none');
      await expect(inclina.locator('.a-brillo')).toBeHidden();
      await page.mouse.move(1, 1);
      await enSuLugar(360, 320);
      await page.emulateMedia({ reducedMotion: antes ? 'reduce' : 'no-preference' });
      await pie.locator('dd').first().evaluate((dd) => { dd.textContent = 'Reformer 10'; });
      expect(await renglones(), 'con «Reformer 10» a 360').toEqual([]);
      // D-58: en tableta (desde 600) Reserva hecha empieza a 72 de arriba y su foto mide 190 de alto, con el mismo encuadre.
      await page.setViewportSize({ width: 768, height: 1024 });
      const titulo = page.getByRole('heading', { level: 1, name: /Te esperamos/ });
      const arriba = () => titulo.evaluate((h) => getComputedStyle(h.closest('.a-sube')!.parentElement!).paddingTop);
      const foto = page.getByRole('region', { name: 'Tu boleto' }).locator('figure');
      await expect.poll(arriba).toBe('72px');
      await expect(foto).toHaveCSS('height', '190px');
      await enSuLugar(768, 520);
      await inclinadoEnSuLugar(768);
      await expect(foto.locator('img')).toHaveCSS('object-position', '50% 26%');
      await page.setViewportSize({ width: 390, height: 844 });
      await expect.poll(arriba).toBe('24px');
      await expect(foto).toHaveCSS('height', '128px');
    } else {
      // Computadora: la ventana se mece, luego se corta el talón (desde 2.2 s) y se inclina con el cursor. Sin papelitos.
      const ventana = page.getByRole('dialog', { name: /^Te esperamos/ });
      const inclina = ventana.locator('.a-inclina');
      const talon = ventana.getByRole('group', { name: /^Tu reformer \d+$/ });
      await expect(talon).toHaveCSS('animation-name', 'a-suelta');
      await expect(talon).toHaveCSS('animation-delay', '2.2s');
      await expect(talon).toHaveCSS('animation-duration', '0.9s');
      await expect(inclina).toHaveCSS('animation-name', 'a-mece');
      await expect(page.locator('.a-papel')).toHaveCount(0);
      await seInclina(page, inclina);
      // Con «reducir movimiento», quieta y sin luz.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await cursorEn(page, inclina, 0.9, 0.1);
      await expect(inclina).toHaveCSS('transform', 'none');
      await expect(inclina.locator('.a-brillo')).toBeHidden();
      await expect(talon).toHaveCSS('animation-name', 'none');
      await page.emulateMedia({ reducedMotion: 'no-preference' });
    }
  });

  test('con el teclado, el reformer que tiene el foco lleva su aro de 2 px', async ({ page }) => {
    await visit(page, '/');
    await abrirUnaClase(page, 1);
    const salon = page.getByRole('group', { name: 'Elige tu reformer' }).filter({ visible: true });
    const libre = salon.getByRole('button', { disabled: false }).first();
    await expect(libre).toBeVisible();
    // Con el dedo o el ratón no sale; con Tab, sí.
    await expect(libre).toHaveCSS('outline-style', 'none');
    for (let i = 0; i < 60 && !(await libre.evaluate((b) => b === document.activeElement)); i++) await page.keyboard.press('Tab');
    await expect(libre).toBeFocused();
    await expect(libre).toHaveCSS('outline-style', 'solid');
    await expect(libre).toHaveCSS('outline-width', '2px');
    await expect(libre).toHaveCSS('outline-color', 'rgb(44, 44, 44)');
  });

  test('cerrar regresa al horario, en ese día', async ({ page }) => {
    await visit(page, '/');
    await abrirUnaClase(page, 3);
    if (esComputadora(page)) await panel(page).getByRole('link', { name: 'Cerrar' }).click();
    else await panel(page).getByRole('button', { name: 'Cerrar' }).click();
    await expect(page).toHaveURL(/\/\?dia=\d{4}-\d{2}-\d{2}/);
  });

  test('una clase que ya no existe dice que ya no está en el horario', async ({ page }) => {
    await visit(page, '/clase/00000000-0000-4000-8000-000000000000');
    const p = esComputadora(page) ? page.getByRole('complementary', { name: 'Tu reserva' }) : page.getByRole('dialog');
    await expect(p.getByText('Esa clase ya no está en el horario.')).toBeVisible();
    await expect(p.getByRole('link', { name: 'Ver el horario' })).toBeVisible();
    await revisarAccesibilidad(page);
  });

  test('si ya tiene lugar, «Ver mi reserva»', async ({ page }) => {
    // La clase que Sofía ya tiene desde la preparación (la última hasta hoy + 6). No reserva otra: los días 1 a 5 ya los
    // usan sus demás pruebas (1 y 2 reservan, 3 es «cerrar», 4 y 5 son «lugar tomado») y de noche, pasada la última clase
    // de hoy, la tira trae solo seis días con lugar (0 a 5): el sexto que usaba en celular solo existía de día. En el
    // horario su clase no es liga («Tu lugar · N»): se abre por su dirección.
    await visit(page, `/clase/${claseDeSofia()}`);
    await expect(panel(page).getByText('Ya tienes lugar en esta clase.')).toBeVisible();
    await expect(panel(page).getByRole('link', { name: 'Ver mi reserva' })).toHaveAttribute('href', '/mis-clases');
    await revisarAccesibilidad(page);
  });
});

test.describe('Quien nunca ha tenido paquete', () => {
  test.use({ storageState: NUNCA });

  test('llega a Elegir lugar con el botón apagado: en celular «Todavía no tienes clases.»; en computadora, la frase larga', async ({ page }) => {
    await visit(page, '/');
    await abrirUnaClase(page);
    const p = panel(page);
    await expect(p.getByRole('button', { name: /Reservar el lugar/ })).toBeDisabled();
    // 4c (f-lug, elegido por el usuario): en la hoja, la frase corta; en la columna cabe la larga.
    const [corta, larga] = ['Todavía no tienes clases.', 'Todavía no tienes paquete. Elige uno y aparta este lugar.'];
    await expect(p.getByText(esComputadora(page) ? larga : corta, { exact: true })).toBeVisible();
    await expect(p.getByText(esComputadora(page) ? corta : larga, { exact: true })).toHaveCount(0);
    await expect(p.getByRole('link', { name: 'Ver paquetes' })).toBeVisible();
    await revisarAccesibilidad(page);
  });
});

// Lugar tomado (lectura 10). Cómo se ve lo cambia la tarea 16 con el dibujo de Fable; lo que hace se prueba desde aquí.
// Nueva pierde el lugar y no reserva. «La primera reserva» ya no depende de eso: entra con su propia Nueva (`entrarComoNueva`).
for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Lugar tomado (${ancho})`, () => {
    test.use({ storageState: ancho === 'cel' ? NUEVA_CEL : NUEVA_COMPU });

    test('si alguien le gana el lugar mientras confirma, elige otro', async ({ page, browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      await visit(page, '/');
      // Un día distinto por ancho: Sofía toma el lugar en los dos y no puede tener dos lugares en la misma clase.
      // Sofía ya reservó en los días 1 y 2 (arriba); el 3 es el de «cerrar».
      const url = await abrirUnaClase(page, ancho === 'cel' ? 4 : 5);
      const p = panel(page);
      const elegido = p.getByRole('group', { name: 'Elige tu reformer' }).getByRole('button', { pressed: true });
      const n = (await elegido.getAttribute('aria-label'))!.match(/Reformer (\d+)/)![1];

      // Sofía, en otra ventana, toma ese mismo reformer.
      const otra = await browser.newPage({ storageState: ALUMNA, viewport: info.project.use.viewport, baseURL: info.project.use.baseURL });
      await otra.goto(url);
      const q = esComputadora(otra) ? otra.getByRole('complementary', { name: 'Tu reserva' }) : otra.getByRole('dialog');
      await q.getByRole('button', { name: new RegExp(`^Reformer ${n}, `) }).click();
      await q.getByRole('button', { name: `Reservar el lugar ${n}` }).click();
      await expect(otra).toHaveURL(/\/hecha$/);
      await otra.close();

      await p.getByRole('button', { name: `Reservar el lugar ${n}` }).click();
      // Lectura 22: el aviso va dentro del salón; desde la 4c (f-lug), corto y en un renglón. El que le ganaron dice «Ocupado».
      const salon = p.getByRole('region', { name: 'El salón' });
      await expect(salon.getByRole('alert')).toHaveText('Alguien tomó ese lugar. Elige otro.');
      expect(await salon.getByRole('alert').evaluate((el) => Math.round(el.getBoundingClientRect().height))).toBe(21);
      // Con el error, el error va solo: sin el renglón bajo el botón ni la nota de llegar y cancelar (tampoco en la columna).
      await expect(p.getByText(/^Usa (1 de tus \d+ clases|tu última clase)$|^Va con tu Ilimitado$/)).toHaveCount(0);
      await expect(p.getByText(/minutos? antes\.|Llega puntual\./)).toHaveCount(0);
      await expect(p.getByRole('button', { name: `Reformer ${n}, se acaba de ocupar` })).toBeDisabled();
      await expect(salon.getByText('Ocupado', { exact: true })).toBeVisible();
      await expect(salon.getByText(/^Elegiste el reformer/)).toHaveCount(0);
      await expect(p.getByRole('button', { name: /^Reservar el lugar \d+$/ })).toBeEnabled();
      await revisarAccesibilidad(page);
    });
  });
}

// Clase llena (lectura 10): la clase tiene un solo lugar libre y otra alumna lo toma mientras la primera confirma.
// scripts/e2e-prepare.ts deja dos clases con 4 de 5 lugares ocupados («Último lugar»): la primera para el celular, la última para la computadora.
for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Clase llena (${ancho})`, () => {
    test.use({ storageState: ancho === 'cel' ? NUEVA_CEL : NUEVA_COMPU });

    test('si le ganan el último lugar, el salón se queda lleno y la manda al horario', async ({ page, browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      await visit(page, '/');
      const porDia = page.getByRole('button', { name: 'Ver el día' }).filter({ visible: true });
      if ((await porDia.getAttribute('aria-pressed')) !== 'true') await porDia.click();
      const dias = page.getByRole('group', { name: 'Días' }).getByRole('button');
      const hallazgos: { dia: number; href: string }[] = [];
      for (let i = 0; i < (await dias.count()); i++) {
        await dias.nth(i).click();
        await expect(dias.nth(i)).toHaveAttribute('aria-pressed', 'true');
        const ultimas = page.getByRole('main').getByRole('link', { name: /Último lugar\. Reservar$/ }).filter({ visible: true });
        for (let j = 0; j < (await ultimas.count()); j++) hallazgos.push({ dia: i, href: (await ultimas.nth(j).getAttribute('href'))! });
      }
      // Cada ancho toma la suya, en el orden en que corran: el celular la primera y la computadora la última (la otra puede ya estar llena).
      expect(hallazgos.length).toBeGreaterThan(0);
      const { dia, href } = ancho === 'cel' ? hallazgos[0] : hallazgos[hallazgos.length - 1];
      await dias.nth(dia).click();
      await expect(dias.nth(dia)).toHaveAttribute('aria-pressed', 'true');
      await page.getByRole('main').locator(`a[href="${href}"]`).filter({ visible: true }).click();
      await expect(page).toHaveURL(new RegExp(`${href}`));
      const p = panel(page);
      await expect(p.getByRole('button', { name: /^Reservar el lugar \d+$/ })).toBeEnabled();

      // Sofía, en otra ventana, toma el último lugar.
      const otra = await browser.newPage({ storageState: ALUMNA, viewport: info.project.use.viewport, baseURL: info.project.use.baseURL });
      await otra.goto(href);
      const q = esComputadora(otra) ? otra.getByRole('complementary', { name: 'Tu reserva' }) : otra.getByRole('dialog');
      await q.getByRole('button', { name: /^Reservar el lugar \d+$/ }).click();
      await expect(otra).toHaveURL(/\/hecha$/);
      await otra.close();

      await p.getByRole('button', { name: /^Reservar el lugar \d+$/ }).click();
      // 4c (f-lug, elegido por el usuario): el título dice que se llenó, sin aviso en el salón; sin ✕, «Ver el horario» la cierra.
      await expect(p.getByRole('heading', { name: /^Se llenó la clase\.?$/ })).toBeVisible();
      await expect(p.getByRole('region', { name: 'El salón' }).getByRole('alert')).toHaveCount(0);
      // Todo ocupado, sin «Ocupado» bajo el que pidió (f-lug-*-llena): no hay otro que elegir.
      await expect(p.getByRole('region', { name: 'El salón' }).getByText('Ocupado', { exact: true })).toHaveCount(0);
      await expect(p.getByText(/Alguien tomó el último lugar/)).toHaveCount(0);
      await expect(p.getByRole('button', { name: 'Cerrar' })).toHaveCount(0);
      await expect(p.getByText(/minutos? antes\.|Llega puntual\./)).toHaveCount(0);
      await expect(p.getByText('No se usó ninguna clase de tu paquete.')).toBeVisible();
      await expect(p.getByRole('group', { name: 'Elige tu reformer' }).getByRole('button', { name: /, libre$/ })).toHaveCount(0);
      const salida = p.getByRole('link', { name: 'Ver el horario' });
      await expect(salida).toBeVisible();
      // El botón que tenía el foco desapareció: el foco pasa a «Ver el horario».
      await expect(salida).toBeFocused();
      await expect(p.getByRole('button', { name: /Reservar el lugar/ })).toHaveCount(0);
      await revisarAccesibilidad(page);
    });
  });
}

/** Un Safari de iPhone con una versión que no se conoce (19 a 25): los pasos de «desde otra app o sin saber la versión». */
const IPHONE_SIN_VERSION = IPHONE_27.replace('Version/27.0', 'Version/22.0');

/**
 * «Pon LÜMA en tu inicio» en un iPhone (cuarta página de la 4c, grupo 9: `g-pon-390`, `g-pon-360`, `g-pon-768`). Sin ✕:
 * «Entendido» es la salida (D-67) y siempre está a la vista; «En iPhone · N toques» es el único renglón de apoyo; a 360
 * con 5 toques la hoja llega a su tope de 85 % (629) y rueda de 24 a 28 px (crítica 1, `l-pon-360`); con la ayuda cerrada
 * o abierta, rueda si y solo si llegó a su tope; en tableta, ventana de 520 al centro. Los demás altos aún no se miden en
 * la app (`SIN_MEDIR`): la prueba los anota (`alto-sin-dibujo`) para escribirlos aquí con lo que dé la CI. A 390 el
 * dibujo da 653 al abrir y 657 la más alta (`DIBUJO-l.md`, «abre / la más alta»). `url` es la de Reserva hecha, donde la tarjeta la abre; `sesion`, la de la alumna que reservó.
 */
async function ponLumaEnIPhone(browser: Browser, info: TestInfo, url: string, sesion: Awaited<ReturnType<BrowserContext['storageState']>>, paso: (p: string) => void = () => {}) {
  // Sin medir en la app (crítica 1, T7): se anotan, no se comprueban, hasta escribirlos con lo que mida la CI. A 390 el
  // dibujo da 653 al abrir y 657 la más alta (`DIBUJO-l.md`, «abre / la más alta»); 629 a 360 con 5 toques es el tope de
  // 85 % y sí se comprueba. Al anotar los de 390 y los de tableta (768) con la CI, se comparan con 653 y 657 del dibujo, no
  // se copian: si no cuadran, se busca por qué antes de escribirlos. Para la tableta el dibujo no da un alto propio de esta
  // hoja (solo «ventana de 520 al centro»).
  const SIN_MEDIR = null;
  const [TABLETA_27, TABLETA_26, TABLETA_SIN, TABLETA_18, SIN_360, IOS18_360, IOS18_390, IOS27_390, IOS26_390, SIN_390] = Array<number | null>(10).fill(SIN_MEDIR);
  const casos = [
    { ua: IPHONE_27, toques: 5, cerrada: { 360: 629, 390: IOS27_390, 768: TABLETA_27 }, primero: 'Toca las tres líneas o Compartir' },
    { ua: IPHONE, toques: 5, cerrada: { 360: 629, 390: IOS26_390, 768: TABLETA_26 }, primero: 'Toca los tres puntos o Compartir' },
    { ua: IPHONE_SIN_VERSION, toques: 4, cerrada: { 360: SIN_360, 390: SIN_390, 768: TABLETA_SIN }, primero: 'Busca Compartir' },
    { ua: IPHONE_18, toques: 3, cerrada: { 360: IOS18_360, 390: IOS18_390, 768: TABLETA_18 }, primero: 'Toca Compartir' },
  ];
  const ALTO = { 360: 740, 390: 844, 768: 1024 } as const;
  for (const c of casos) {
    const ip = await browser.newPage({
      userAgent: c.ua,
      viewport: { width: 360, height: 740 },
      baseURL: info.project.use.baseURL,
      isMobile: info.project.use.isMobile,
      hasTouch: info.project.use.hasTouch,
      deviceScaleFactor: info.project.use.deviceScaleFactor,
      locale: 'es-MX',
      storageState: sesion,
    });
    paso(`iPhone de ${c.toques} toques (${c.primero}): abre`);
    await ip.goto(url);
    // Hidratada antes del toque: un toque antes de hidratar se pierde. (Hasta el 2026-12-14 lo tapaba la hoja que se abre
    // sola a los 1.2 s, hecha.tsx, porque estas pestañas entraban con NUEVA_CEL, sin la marca de «instalar»; y si el toque
    // llegaba después de esos 1.2 s, con la máquina cargada, la hoja ya tapaba la tarjeta y el toque esperaba hasta el tope
    // de 60 s. Ahora llevan la sesión de la alumna que reservó, con sus marcas, y la hoja no se abre sola.)
    await ready(ip);
    await ip.getByRole('button', { name: /^Pon LÜMA en tu inicio/ }).click();
    const hoja = ip.getByRole('dialog', { name: 'Pon LÜMA en tu inicio.' });
    await expect(hoja).toBeVisible();
    await expect(hoja.getByRole('listitem')).toHaveCount(c.toques);
    await expect(hoja.getByRole('listitem').first()).toContainText(c.primero);
    // Sin ✕: solo «Entendido» y la ayuda. Un renglón de apoyo: los pasos no son apoyo, son el contenido.
    await expect(hoja.getByRole('button', { name: 'Cerrar' })).toHaveCount(0);
    await expect(hoja.getByRole('button')).toHaveText(['¿No te aparece «Agregar a Inicio»?', 'Entendido']);
    await expect(hoja.getByText(`En iPhone · ${c.toques} toques`, { exact: true })).toBeVisible();
    const entendido = hoja.getByRole('button', { name: 'Entendido' });
    const ayuda = hoja.getByRole('button', { name: '¿No te aparece «Agregar a Inicio»?' });
    const caja = async () => (await hoja.boundingBox())!;
    const rueda = () => hoja.evaluate((e) => e.scrollHeight > e.clientHeight + 1);
    /** «Entendido» entero dentro de la hoja y de la pantalla. */
    const aLaVista = async () => {
      const h = await caja();
      const b = (await entendido.boundingBox())!;
      return b.y >= h.y && b.y + b.height <= h.y + h.height + 0.5 && b.y + b.height <= ip.viewportSize()!.height + 0.5;
    };
    const altoCerca = (alto: number) => expect.poll(async () => Math.abs((await caja()).height - alto), { message: `alto ${alto}` }).toBeLessThanOrEqual(1);

    for (const w of [360, 390, 768] as const) {
      paso(`  a ${w}`);
      await ip.setViewportSize({ width: w, height: ALTO[w] });
      if ((await ayuda.getAttribute('aria-expanded')) === 'true') await ayuda.click();
      // La ayuda se cierra en 0.35 s: a 390 la hoja sigue unos 20 ms en su tope (717, rueda) y luego baja a 630 sin rodar.
      // «Rueda» y el alto se leen en dos momentos: en la CI de main 50470006203 «rueda» cayó en el tope y el alto un cuadro
      // después (704). Se mide cuando termina de cerrar, como al abrir.
      await expect.poll(() => hoja.evaluate((e) => e.getAnimations({ subtree: true }).some((a) => a.playState !== 'finished' && a.playState !== 'idle')), { message: `${w}: la ayuda termina de cerrar` }).toBe(false);
      const alto = c.cerrada[w];
      if (alto === null) {
        await expect.poll(aLaVista, { message: `${w}: «Entendido» a la vista antes de anotar el alto` }).toBe(true);
        info.annotations.push({ type: 'alto-sin-dibujo', description: `${c.primero} · ${w}: ${Math.round((await caja()).height * 10) / 10}` });
      } else await altoCerca(alto);
      // A 360 × 740 con 5 toques ya llega al tope de 85 % (629) y rueda. El dibujo (`DIBUJO-l` §3) decía de 24 a 28 px con
      // la letra de 17; con la letra chica (C7, 16 hasta 400 px) rueda 9, medido en la CI (corrida 50067501050, los dos
      // intentos). Decidido por el usuario: se mide en la CI y se fija aquí; los topes no cambian.
      if (w === 360 && c.toques === 5) {
        const sobra = await hoja.evaluate((e) => e.scrollHeight - e.clientHeight);
        expect(Math.abs(sobra - 9), '360 con 5 toques: rueda 9 px con la letra chica').toBeLessThanOrEqual(1);
      }
      // Rueda si y solo si llegó a su tope (85 %; 90 % en tableta), como con la ayuda abierta.
      expect(await rueda(), `${w}: rueda con la ayuda cerrada solo en su tope`).toBe((await caja()).height >= ALTO[w] * (w === 768 ? 0.9 : 0.85) - 0.5);
      // La hoja termina de subir (0.5 s) antes de medir dónde queda.
      await expect.poll(aLaVista, { message: `${w}: «Entendido» a la vista` }).toBe(true);
      if (w === 768) {
        // Tableta: la ventana de 520 al centro, sin asa.
        await expect.poll(async () => { const h = await caja(); return [Math.round(h.width), Math.round(h.x), Math.round((ALTO[w] - h.height) / 2 - h.y)]; }).toEqual([520, 124, 0]);
      } else {
        expect((await caja()).width).toBe(w);
      }
      await ayuda.click();
      await expect(hoja.getByText('Está al final de la lista')).toBeVisible();
      // La ayuda se abre en 0.35 s (grid-template-rows). A 360 hay un cuadro en que la hoja ya mide 628.8 (pasa «alto 629»)
      // y lo de dentro todavía cabe (no rueda): se mide cuando termina de abrir, no a medio camino.
      await expect.poll(() => hoja.evaluate((e) => e.getAnimations({ subtree: true }).some((a) => a.playState !== 'finished' && a.playState !== 'idle')), { message: `${w}: la ayuda termina de abrir` }).toBe(false);
      // Rueda si y solo si llegó a su tope (85 %; 90 % en tableta); «Entendido» sigue a la vista.
      expect(await rueda(), `${w}: rueda con la ayuda abierta solo en su tope`).toBe((await caja()).height >= ALTO[w] * (w === 768 ? 0.9 : 0.85) - 0.5);
      expect((await caja()).height).toBeLessThanOrEqual(ALTO[w] * (w === 768 ? 0.9 : 0.85) + 0.5);
      await expect.poll(aLaVista, { message: `${w}: «Entendido» a la vista con la ayuda abierta` }).toBe(true);
    }
    await entendido.click();
    await expect(hoja).toHaveCount(0);
    paso('  cierra');
    await ip.close();
  }
}

/**
 * Entra como la Nueva de este intento y este ancho (`primera<intento>-<ancho>`, al final de scripts/e2e-prepare.ts): un
 * paquete, ninguna reserva y nadie más la usa. «Primera» es tener una sola reserva en toda su vida (`hecha.first`): con una
 * alumna compartida, el reintento de la CI corría sobre la reserva que dejó el primer intento y ya no podía pasar.
 */
async function entrarComoNueva(page: Page, info: TestInfo, ancho: 'cel' | 'compu') {
  expect(info.retry, 'scripts/e2e-prepare.ts prepara una Nueva para el primer intento y otra para el reintento').toBeLessThan(2);
  await visit(page, '/entrar');
  await pedirCodigo(page, `primera${info.retry}-${ancho}@prueba.mx`);
  await escribirCodigo(page);
  await expect(page.getByRole('heading', { name: 'Escribe tu código.' })).toBeHidden({ timeout: 45_000 });
  await page.waitForURL((u) => !u.pathname.startsWith('/entrar'));
}

// Tras la primera reserva (lecturas 13 y 14). Cada intento con su propia Nueva, sin reservas (`entrarComoNueva`).
for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`La primera reserva (${ancho})`, () => {
    // Instrumento (la CI no sube trazas; el primer intento del 2026-12-14 se pasó de los 60 s sin decir dónde): cada paso con
    // su segundo, y si la prueba falla, la lista va al registro. El último renglón es lo último que empezó.
    let pasos: string[] = [];
    test.afterEach(({}, i) => {
      if (i.status !== i.expectedStatus) console.log(`La primera reserva (${ancho}), intento ${i.retry}, pasos:\n${pasos.join('\n')}`);
    });

    test('reserva hecha; después «¿Te recordamos tu clase?» y, en celular, «Pon LÜMA en tu inicio»', async ({ page, browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      const t0 = Date.now();
      pasos = [];
      const paso = (p: string) => void pasos.push(`${((Date.now() - t0) / 1000).toFixed(1).padStart(5)} s  ${p}`);
      // El navegador de pruebas puede traer los avisos ya negados: aquí es como si nunca se le hubiera preguntado.
      await page.addInitScript(() => {
        Object.defineProperty(Notification, 'permission', { get: () => 'default' });
        Notification.requestPermission = async () => 'denied';
      });
      paso('entra');
      await entrarComoNueva(page, info, ancho);
      paso('abre el horario');
      await visit(page, '/');
      paso('abre una clase');
      await abrirUnaClase(page);
      paso('reserva');
      await panel(page).getByRole('button', { name: /^Reservar el lugar \d+$/ }).click();
      await expect(page).toHaveURL(/\/hecha$/);
      paso('reserva hecha');

      const avisos = page.getByRole('dialog', { name: '¿Te recordamos tu clase?' });
      if (esComputadora(page)) {
        const ventana = page.getByRole('dialog', { name: 'Te esperamos, Nueva.' });
        await expect(ventana).toBeVisible();
        await expect(ventana.getByRole('group', { name: /^Tu reformer \d+$/ })).toBeVisible();
        // Reservar sigue encendido en el menú de un lado (con la ventana abierta el menú queda oculto para el lector).
        await expect(page.getByRole('complementary', { name: 'Menú', includeHidden: true }).getByRole('link', { name: 'Reservar', includeHidden: true })).toHaveAttribute('aria-current', 'page');
        await revisarAccesibilidad(page);
        await ventana.getByRole('button', { name: 'Seguir en el horario' }).click();
        await expect(avisos).toBeVisible();
        await expect(avisos.getByText(/^Así se ve en/)).toBeVisible();
        // El aviso de ejemplo, con el ícono elegido en Ajustes (aquí, el de inicio; con otro: tests/alumna-icono-elegido.test.tsx).
        await expect(avisos.locator('img')).toHaveAttribute('src', '/reservas/icono-apple-marfil-carbon.png');
        // 36 con esquinas de 9 en Mac y 32 con 4 en Windows, con la línea fina por dentro (parte D de la 4c).
        const mac = (await avisos.getByText(/^Así se ve en/).textContent())!.includes('Mac');
        expect(await iconoApp(avisos.locator('img'))).toEqual({ ancho: mac ? 36 : 32, alto: mac ? 36 : 32, radio: mac ? '9px' : '4px', borde: '0px', linea: LINEA_ICONO });
        // Con ✕ y sin «Ahora no» (D-69; crítica 1, 2026-12-15): la ✕ hace lo que hacía «Ahora no».
        await expect(avisos.getByRole('button', { name: 'Ahora no' })).toHaveCount(0);
        await avisos.getByRole('button', { name: 'Cerrar' }).click();
        await expect(page).toHaveURL(/\/\?dia=/);
      } else {
        await expect(page.getByRole('heading', { level: 1, name: 'Te esperamos, Nueva.' })).toBeVisible();
        await expect(page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Reservar' })).toHaveAttribute('aria-current', 'page');
        paso('accesibilidad');
        await revisarAccesibilidad(page);
        paso('«¿Te recordamos tu clase?»');
        await expect(avisos).toBeVisible();
        await expect(avisos.locator('img')).toHaveAttribute('src', '/reservas/icono-apple-marfil-carbon.png');
        // 44 con esquinas de 12, con la línea fina por dentro (parte D de la 4c).
        expect(await iconoApp(avisos.locator('img'))).toEqual({ ancho: 44, alto: 44, radio: '12px', borde: '0px', linea: LINEA_ICONO });
        // `e-hoj-rec-390` de la 4c: un solo renglón de apoyo; con ✕ y sin «Ahora no» (D-69; crítica 1, 2026-12-15); no pasa de 85 %.
        await expect(avisos.getByText(/^\d+ horas? antes, y si algo cambia\.$/)).toBeVisible();
        // Grupo 6 de la sexta página de la 4c: ese renglón no se parte, tampoco a 360 × 740.
        const ancho = page.viewportSize()!;
        await page.setViewportSize({ width: 360, height: 740 });
        const apoyo = avisos.getByText(/^\d+ horas? antes, y si algo cambia\.$/);
        expect(await apoyo.evaluate((e) => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)))).toBe(1);
        await page.setViewportSize(ancho);
        await expect(avisos.getByText(/Nada de promociones/)).toBeHidden();
        await expect(avisos.getByRole('button', { name: 'Cerrar' })).toBeVisible();
        await expect(avisos.getByRole('button', { name: 'Ahora no' })).toHaveCount(0);
        expect((await avisos.boundingBox())!.height).toBeLessThanOrEqual(page.viewportSize()!.height * 0.85 + 0.5);
        paso('«Sí, avísame»');
        await avisos.getByRole('button', { name: 'Sí, avísame' }).click();
        const instalar = page.getByRole('dialog', { name: 'Pon LÜMA en tu inicio.' });
        await expect(instalar.getByText('En Android · 3 toques')).toBeVisible();
        // Sin ✕ también en Android: es la misma hoja y «Entendido» es su salida (D-67).
        await expect(instalar.getByRole('button', { name: 'Cerrar' })).toHaveCount(0);
        await instalar.getByRole('button', { name: 'Entendido' }).click();
        await expect(instalar).toHaveCount(0);
        // La tarjeta se queda, con el ícono elegido en Ajustes (aquí, el de inicio: la Ü en carbón sobre marfil).
        const tarjeta = page.getByRole('button', { name: 'Pon LÜMA en tu inicio Tus clases a un toque. Te decimos cómo.' });
        await expect(tarjeta.locator('img')).toHaveAttribute('src', '/reservas/icono-apple-marfil-carbon.png');
        paso('la tarjeta');
        await tarjeta.click();
        await expect(instalar).toBeVisible();
        await ponLumaEnIPhone(browser, info, page.url(), await page.context().storageState(), paso);
        paso('termina');
      }
    });
  });
}
test.describe('Con un paso pendiente de la primera vez', () => {
  test('Entrar regresa a la clase que abrió', async ({ page }) => {
    // Sin cuenta, toca una clase: Entrar con `volver`.
    await visit(page, '/');
    if (!esComputadora(page)) await elegirDia(page, 1);
    await page.getByRole('main').getByRole('link', { name: /Reservar$/ }).filter({ visible: true }).first().click();
    await expect(page).toHaveURL(/\/entrar\?volver=%2Fclase%2F/);
    const clase = decodeURIComponent(new URL(page.url()).searchParams.get('volver')!);
    // Entra con un correo nuevo y se queda en Tus datos: ya tiene sesión, pero le falta un paso.
    await pedirCodigo(page, correoDe(page, 'pendiente'));
    await escribirCodigo(page);
    await expect(page.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
    // Abre la clase por su dirección: el layout la manda a terminar, y Entrar sabe a dónde regresar.
    await page.goto(clase);
    await expect(page).toHaveURL(new RegExp(`/entrar\\?volver=${encodeURIComponent(clase).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
  });
});

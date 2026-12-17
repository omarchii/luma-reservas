import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { ANCHOS, ESPERA_CEL, ESPERA_COMPU, OFERTA_CEL, OFERTA_COMPU, OFERTA_SIN, OFERTA_VENCE, abrirUnaClase, casos, conTiraLarga, diaConLugar, esComputadora, letraGrande, revisarAccesibilidad, sesionYa, tomaElFoco, visit } from './alumna-helpers';
import { ruedaSoloElCuerpo } from './hoja-tope';

// La lista de espera del 2e-espera (tarea 13). Elena es la de la lista; Olga, la de sus lugares liberados (sus ofertas
// salen al abrir la app y taparían a las demás). Los datos los prepara scripts/e2e-prepare.ts; cada acción que cambia la
// base usa su propia clase (`casos`), y las dos describe van en serie y en el orden en que gastan sus datos.
//
// La revisión de accesibilidad va solo sobre la pieza nueva (la hoja, la columna o la ventana): el horario de atrás trae
// clases llenas, y la hora y el coach de la clase llena (45-50 % de opacidad) los marca axe por contraste. Eso lo decide el
// diseño (pendiente de Fable); aquí no se esconde, solo no se mezcla con la pantalla nueva.

const OTRO = 'Su cuenta es del otro ancho';
/** La lista: la hoja en celular, la columna derecha en computadora. */
const lista = (page: Page) => (esComputadora(page) ? page.getByRole('complementary', { name: 'Lista de espera' }) : page.getByRole('dialog'));
const SELECTOR_LISTA = (page: Page) => (esComputadora(page) ? '[aria-label="Lista de espera"]' : '[role="dialog"]');
const ventana = (page: Page) => page.getByRole('dialog', { name: /Se liberó tu/ });
/** El aviso que flota al llegar al horario (D-63): «Verlo» con un lugar, «Verlos» con dos o más. */
const flota = (page: Page) => page.locator('[data-aviso-oferta]');
const YA_TOMADO = 'Ya tomaste este lugar.';

/** La respuesta de una acción (POST con `next-action`): trae la página ya vuelta a pintar. */
const respuestaDeAccion = (page: Page) => page.waitForResponse((r) => r.request().method() === 'POST' && r.request().headers()['next-action'] !== undefined);

/** Toma el lugar de esa clase en otra pestaña de la misma sesión: «el otro aparato» de G24. */
async function tomarEnOtraPestana(context: BrowserContext, classId: string) {
  const otra = await context.newPage();
  await visit(otra, `/clase/${classId}`);
  await ventana(otra).getByRole('button', { name: 'Tomar mi lugar' }).click();
  await expect(otra).toHaveURL(/\/hecha$/);
  await otra.close();
}

/**
 * La semana de computadora (DESIGN_RULES §6): `fn` corre con el horario por semana y al final se regresa a «Ver el día»,
 * porque la vista se guarda (`saveScheduleViewAction`) y las demás pruebas abren por día.
 */
async function conLaSemana(page: Page, fn: (semana: Locator) => Promise<void>) {
  await page.getByRole('button', { name: 'Ver la semana' }).filter({ visible: true }).click();
  try {
    await fn(page.getByRole('region', { name: 'Las clases de la semana' }));
  } finally {
    await page.setViewportSize({ width: 1440, height: 900 });
    await Promise.all([
      page.waitForResponse((r) => r.request().method() === 'POST' && r.request().headers()['next-action'] !== undefined),
      page.getByRole('button', { name: 'Ver el día' }).filter({ visible: true }).click(),
    ]);
  }
}

/** Los anchos de la regla nueva en la app de la alumna (1024 a 1440), con los de en medio donde cambia el armazón. */
const ANCHOS_SEMANA = [1024, 1100, 1200, 1215, 1280, 1366, 1440];

/**
 * Cada ícono que se ve en una celda de la semana (el de «Te espera», «En lista» y «Tuya», o el punto de «Último»): que
 * no esté aplastado ni el texto cortado, y que de la orilla de la celda a lo primero (el ícono) y de lo último (el fin del
 * texto) a la otra orilla haya al menos 3 px después del contorno, si la celda lo lleva (el de «Te espera» o el de la
 * clase elegida, 1.5 px). Devuelve lo que no cumple. Mide un cuadro después: el ícono de «Te espera» lo decide la
 * página midiendo la palabra (`IconoTeEspera`, week-grid.tsx) cuando la celda cambia de ancho.
 */
function iconosApretados(semana: Locator) {
  return semana.evaluate(async (sec) => {
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
    const mal: string[] = [];
    for (const ic of sec.querySelectorAll<Element>('a > svg, span > svg, a > i, span > i')) {
      if (ic.tagName === 'I' && ic.textContent) continue; // la etiqueta del día («HOY», «LUN»), no un punto
      const celda = ic.parentElement!;
      const q = celda.getBoundingClientRect();
      const i = ic.getBoundingClientRect();
      if (!i.width || getComputedStyle(ic).display === 'none') continue;
      const txt = [...celda.children].find((x) => x.tagName === 'SPAN' && getComputedStyle(x).display !== 'none' && !x.classList.contains('sr-only'));
      if (!txt) continue;
      const r = document.createRange();
      r.selectNodeContents(txt);
      const t = r.getBoundingClientRect();
      const lleno = ic.tagName === 'I' ? 5 : 14;
      const borde = getComputedStyle(celda).boxShadow.includes('inset') ? 1.5 : 0;
      const aire = Math.min(i.left - q.left, q.right - t.right) - borde;
      if (i.width < lleno - 0.1 || aire < 3 - 0.05) mal.push(`«${txt.textContent}» en ${q.width.toFixed(1)} px: ícono de ${i.width.toFixed(1)} de ${lleno}, ${aire.toFixed(1)} px de aire`);
    }
    return mal;
  });
}

/**
 * Una celda a todos los anchos, de 40 a 110 px de medio en medio (se le fija el ancho): cada vez que su ícono se ve, que
 * tenga sus 3 px de aire después del contorno, y que a 110 px sí se vea. Así se prueba el umbral de cada celda también
 * con los anchos que esta semana de prueba no trae (los de seis columnas) y con el contorno de la clase elegida.
 * Cada ancho se mira un cuadro después de ponerlo (ver `iconosApretados`).
 */
function barrido(celda: Locator) {
  return celda.evaluate(async (c: HTMLElement) => {
    const mal: string[] = [];
    const ic = c.querySelector(':scope > svg, :scope > i')!;
    const txt = [...c.children].find((x) => x.tagName === 'SPAN' && !x.classList.contains('sr-only') && !x.classList.contains('lg:sem-pal:hidden'))!;
    for (let w = 40; w <= 110; w += 0.5) {
      c.style.width = `${w}px`;
      await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
      const se = getComputedStyle(ic).display !== 'none';
      if (!se) {
        if (w === 110) mal.push(`«${txt.textContent}» sin ícono a 110 px`);
        continue;
      }
      const q = c.getBoundingClientRect();
      const i = ic.getBoundingClientRect();
      const r = document.createRange();
      r.selectNodeContents(txt);
      const t = r.getBoundingClientRect();
      const borde = getComputedStyle(c).boxShadow.includes('inset') ? 1.5 : 0;
      const aire = Math.min(i.left - q.left, q.right - t.right) - borde;
      if (aire < 3 - 0.05) mal.push(`«${txt.textContent}» a ${w} px: ${aire.toFixed(2)} px de aire`);
    }
    c.style.width = '';
    return mal;
  });
}

/**
 * Si el ícono de «Te espera» cabe en su celda según la regla (DESIGN_RULES §6): la palabra como se pinta en este aparato,
 * más la separación, el ícono de 14 px y, de cada lado, el contorno de 1.5 y 3 px de aire. Devuelve también la cuenta.
 */
function teEsperaCabe(celda: Locator) {
  return celda.evaluate(async (c) => {
    await document.fonts.ready;
    const palabra = [...c.children].find((x) => x.tagName === 'SPAN' && getComputedStyle(x).display !== 'none' && !x.classList.contains('sr-only'))!;
    const r = document.createRange();
    r.selectNodeContents(palabra);
    const p = r.getBoundingClientRect().width;
    const sep = parseFloat(getComputedStyle(c).columnGap) || 0;
    const necesita = p + sep + 14 + 2 * (1.5 + 3);
    const mide = c.getBoundingClientRect().width;
    return { cabe: mide >= necesita - 0.05, cuenta: `palabra ${p.toFixed(1)} + ${sep} + 14 + 9 = ${necesita.toFixed(1)} px; celda ${mide.toFixed(1)}` };
  });
}

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`La lista de espera (${ancho})`, () => {
    test.describe.configure({ mode: 'serial' });
    test.use({ storageState: ancho === 'cel' ? ESPERA_CEL : ESPERA_COMPU });

    test('una clase llena: anotarse no cuesta y dice «Ya estás en la lista.»; salir no pregunta', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, `/clase/${casos(ancho).llena}`);
      await expect(lista(page).getByRole('heading', { name: 'Esta clase está llena.' })).toBeVisible();
      await expect(lista(page).getByText('Te avisamos si alguien cancela')).toBeVisible();
      await expect(lista(page).getByText('Anotarte no usa clases.')).toBeVisible();
      await revisarAccesibilidad(page, SELECTOR_LISTA(page));
      await lista(page).getByRole('button', { name: 'Anotarme en la lista de espera' }).click();
      await expect(page).toHaveURL(/anotada=1/);
      await expect(lista(page).getByRole('heading', { name: 'Ya estás en la lista.' })).toBeVisible();
      await revisarAccesibilidad(page, SELECTOR_LISTA(page));
      await lista(page).getByRole('button', { name: 'Salir de la lista' }).click();
      await expect(lista(page).getByRole('heading', { name: 'Esta clase está llena.' })).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`/clase/${casos(ancho).llena}$`));
    });

    // Comparación de la tanda 4 de la 4c (parte C, 1): a 360 × 740 el aviso de «No pudimos anotarte…» salía bajo el botón,
    // fuera de la pantalla. Al salir, la hoja rueda hasta que se ve entero. La acción se corta antes de llegar: no anota a nadie.
    test('una clase llena en celular: si anotarse falla, la hoja rueda hasta el aviso, también a 360 × 740', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto || ancho !== 'cel', 'Solo la hoja de celular');
      for (const [width, height] of [[360, 740], [390, 844]]) {
        await page.setViewportSize({ width, height });
        await visit(page, `/clase/${casos(ancho).llena}`);
        await expect(lista(page).getByRole('heading', { name: 'Esta clase está llena.' })).toBeVisible();
        await page.route('**/*', (route) => (route.request().method() === 'POST' && route.request().headers()['next-action'] !== undefined ? route.abort('internetdisconnected') : route.fallback()));
        await lista(page).getByRole('button', { name: 'Anotarme en la lista de espera' }).click();
        const aviso = lista(page).getByRole('alert').filter({ hasText: 'No pudimos anotarte' });
        await expect(aviso).toBeVisible();
        await expect.poll(async () => { const b = (await aviso.boundingBox())!; return b.y >= 0 && b.y + b.height <= height; }, { message: `a ${width} × ${height}` }).toBe(true);
        await page.unrouteAll();
      }
    });

    test('ya anotada: «Sigues en la lista.»; en computadora el horario la marca', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, `/clase/${casos(ancho).anotada}`);
      await expect(lista(page).getByRole('heading', { name: 'Sigues en la lista.' })).toBeVisible();
      await expect(lista(page).getByText('Aún no hay lugar.')).toBeVisible();
      // En celular la hoja es modal y lo de fuera queda oculto para el lector de pantalla: la marca se mira en computadora.
      if (esComputadora(page)) await expect(page.getByRole('link', { name: /estás en la lista de espera$/ }).filter({ visible: true }).first()).toBeVisible();
      await revisarAccesibilidad(page, SELECTOR_LISTA(page));
    });

    test('la semana de computadora: «En lista» y lo demás con ícono solo lo llevan si cabe con aire', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto || ancho !== 'compu', 'Solo la semana de computadora');
      await visit(page, '/');
      await conLaSemana(page, async (semana) => {
        const celda = semana.locator(`a[href^="/clase/${casos(ancho).anotada}"]`);
        await expect(celda.locator('svg')).toBeVisible();
        for (const width of ANCHOS_SEMANA) {
          await page.setViewportSize({ width, height: 900 });
          // D-31: con celdas de menos de 63 px, la forma del celular (solo el ícono y la leyenda abajo); con 63 o más, «En lista».
          const angosta = (await celda.boundingBox())!.width < 63;
          if (angosta) await expect(celda.locator('svg')).toBeVisible();
          await expect(celda.getByText('En lista')).toBeVisible({ visible: !angosta });
          await expect(semana.getByText('Estás en la lista de espera')).toBeVisible({ visible: angosta });
          expect(await iconosApretados(semana), `a ${width}`).toEqual([]);
        }
        // Elegida (en la página de la clase lleva el contorno de 1.5 px): «En lista» y «Último», a todos los anchos.
        await visit(page, `/clase/${casos(ancho).anotada}`);
        await expect(celda).toHaveCSS('box-shadow', /inset/);
        expect(await barrido(celda)).toEqual([]);
        const ultimo = semana.getByRole('link', { name: /último lugar\. Reservar$/ }).first();
        if (await ultimo.count()) {
          const href = (await ultimo.getAttribute('href'))!;
          await visit(page, href);
          const elegida = semana.locator(`a[href="${href}"]`);
          await expect(elegida).toHaveCSS('box-shadow', /inset/);
          expect(await barrido(elegida)).toEqual([]);
        }
        await visit(page, '/');
      });
    });

    test('desde el aviso para todas con la clase otra vez llena: «Ese lugar ya lo tomaron.»', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, `/clase/${casos(ancho).anotada}?aviso=lugar`);
      await expect(lista(page).getByRole('heading', { name: 'Ese lugar ya lo tomaron.' })).toBeVisible();
      await expect(lista(page).getByText('quien lo reserve primero')).toBeVisible();
    });

    test('se acabó el tiempo en celular: la hoja llega a su tope y solo rueda lo de abajo de la cabeza', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto || ancho !== 'cel', 'Solo la hoja de celular');
      // Inesperada 1 de la Red de la tanda 3: rodaba toda la hoja, la ✕ se montaba en la orilla y abajo asomaba la página.
      // A 360 × 740: con el apoyo de un renglón y los botones a 16 (grupo 5 de la sexta página), a 390 × 844 las clases de
      // las pruebas ya caben sin llegar al tope.
      await page.setViewportSize({ width: 360, height: 740 });
      await visit(page, `/clase/${casos(ancho).tiempo}`);
      await expect(lista(page).getByRole('heading', { name: 'Se acabó el tiempo.' })).toBeVisible();
      // La siembra deja más o menos renglones de «Otras clases de ese día» según el día de la semana: a 740 la hoja puede
      // llegar justo a su tope y no rodar. Se mide su alto natural y, si no rodaría con holgura (40 px), se baja la pantalla.
      const natural = await lista(page).evaluate((x) => x.scrollHeight);
      if (Math.floor(740 * 0.85) > natural - 40) {
        await page.setViewportSize({ width: 360, height: Math.max(Math.floor((natural - 40) / 0.85), 400) });
        await visit(page, `/clase/${casos(ancho).tiempo}`);
        await expect(lista(page).getByRole('heading', { name: 'Se acabó el tiempo.' })).toBeVisible();
      }
      await ruedaSoloElCuerpo(lista(page));
    });

    // Grupo 5 de la sexta página de la 4c (`i-esp-*`, con el ícono quieto): en «Esta clase está llena» y «Se acabó el
    // tiempo» los botones van fijos abajo, fuera de lo que rueda, y se ven completos al abrir; rueda solo lo de en medio, que
    // se esconde a 16 px de ellos. El ícono, el título y el apoyo de «Se acabó el tiempo» (un renglón) se quedan quietos.
    test('la clase llena y se acabó el tiempo en celular: los botones fijos abajo y completos; rueda solo lo de en medio', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto || ancho !== 'cel', 'Solo la hoja de celular');
      for (const [caso, boton] of [['llena', 'Anotarme en la lista de espera'], ['tiempo', 'Anotarme otra vez']] as const) {
        for (const [width, height] of [[360, 740], [390, 844]]) {
          const donde = `${caso} a ${width} × ${height}`;
          await page.setViewportSize({ width, height });
          await visit(page, `/clase/${casos(ancho)[caso]}`);
          const hoja = lista(page);
          await expect(hoja.getByRole('heading', { name: caso === 'llena' ? 'Esta clase está llena.' : 'Se acabó el tiempo.' })).toBeVisible();
          await hoja.evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished.catch(() => undefined))));
          const pie = hoja.locator('[data-pie]');
          const principal = hoja.getByRole('button', { name: boton });
          await expect(principal, donde).toBeInViewport({ ratio: 1 });
          if (caso === 'tiempo') {
            const apoyo = hoja.getByText('No se usó ninguna clase de tu paquete.');
            await expect(apoyo).toBeVisible();
            expect(await apoyo.evaluate((e) => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight))), `${donde}: un renglón`).toBe(1);
            await expect(hoja.getByText(/pasó a quien seguía/)).toHaveCount(0);
          }
          // El pie lleva el aire de abajo de la hoja (24) y el espacio entre piezas arriba (16), sin el 12 de antes.
          const h = (await hoja.boundingBox())!;
          const b = (await principal.boundingBox())!;
          const p = (await pie.boundingBox())!;
          expect(Math.round(b.y - p.y), `${donde}: 16 sobre el botón`).toBe(16);
          expect(Math.round(h.y + h.height - p.y - p.height), `${donde}: el pie, pegado abajo`).toBe(0);
          if (!(await hoja.evaluate((x) => x.scrollHeight > x.clientHeight + 1))) continue;
          const quietos = [principal, hoja.getByRole('heading').first(), hoja.locator('[data-cabeza] [aria-hidden]').first()];
          const lugares = () => Promise.all(quietos.map(async (l) => Math.round((await l.boundingBox())!.y * 2) / 2));
          const antes = await lugares();
          await hoja.evaluate((x) => x.scrollTo(0, x.scrollHeight / 2));
          await expect.poll(() => hoja.evaluate((x) => x.scrollTop)).toBeGreaterThan(0);
          expect(await lugares(), `${donde}: el pie, el título y el ícono no se mueven`).toEqual(antes);
          // Lo que rueda pasa por debajo del pie: en los 16 px de arriba del botón se ve el pie, no una fila.
          expect(await pie.evaluate((el, y) => el.contains(document.elementFromPoint(el.getBoundingClientRect().left + 40, y)), b.y - 8), `${donde}: tapa los 16 px`).toBe(true);
          await hoja.evaluate((x) => x.scrollTo(0, x.scrollHeight));
          expect(await lugares()).toEqual(antes);
          await expect(principal).toBeInViewport({ ratio: 1 });
        }
      }
    });

    // Punto 1.1 de la comparación de la tanda 5 de la 4c: en celular, la franja de la manija (que va encima de la cabeza
    // para tapar lo que rueda) medía 22 y le comía los 2 px de arriba a la ✕, también sin rodar. El dibujo (`i-esp-*`, con
    // `.np-h .hoja-c>.circ{top:20px}` de mas-2c.css) la trae entera, a 20 de la orilla de arriba de la hoja; la raya de la
    // manija, a 12. De 600 para arriba (ventana, sin manija) también entera.
    test('la clase llena y se acabó el tiempo: la ✕ entera, a 20 de la orilla de arriba en celular', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto || ancho !== 'cel', 'Solo la cuenta de celular');
      for (const caso of ['llena', 'tiempo'] as const) {
        for (const [width, height] of [[360, 740], [360, 844], [390, 844], [768, 1024]]) {
          const donde = `${caso} a ${width} × ${height}`;
          await page.setViewportSize({ width, height });
          await visit(page, `/clase/${casos(ancho)[caso]}`);
          const hoja = lista(page);
          await expect(hoja.getByRole('heading', { name: caso === 'llena' ? 'Esta clase está llena.' : 'Se acabó el tiempo.' })).toBeVisible();
          await hoja.evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished.catch(() => undefined))));
          const cerrar = hoja.getByRole('button', { name: 'Cerrar' });
          const h = (await hoja.boundingBox())!;
          const x = (await cerrar.boundingBox())!;
          if (width < 600) {
            expect(Math.round(x.y - h.y), `${donde}: la ✕ a 20 de la orilla`).toBe(20);
            const asa = (await hoja.locator('div.touch-none > span').boundingBox())!;
            expect([Math.round(asa.y - h.y), Math.round(asa.y + asa.height - h.y)], `${donde}: la raya, de 12 a 16`).toEqual([12, 16]);
          }
          // Entera: en su primer px de arriba (al centro, dentro del círculo) y en el de abajo se toca la ✕, no la franja.
          const tocaLaX = (y: number) => cerrar.evaluate((el, [cx, cy]) => el.contains(document.elementFromPoint(cx, cy)), [x.x + x.width / 2, y]);
          expect(await tocaLaX(x.y + 1), `${donde}: la ✕ entera arriba`).toBe(true);
          expect(await tocaLaX(x.y + x.height - 1), `${donde}: la ✕ entera abajo`).toBe(true);
        }
      }
    });

    // El apoyo es un renglón también en la columna de computadora, como en la hoja de celular (lo pidió el usuario el
    // 2026-12-12, tras comparar la tanda 5 de la 4c).
    test('se acabó el tiempo: un solo texto y «Anotarme otra vez»', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, `/clase/${casos(ancho).tiempo}`);
      await expect(lista(page).getByRole('heading', { name: 'Se acabó el tiempo.' })).toBeVisible();
      await expect(lista(page).getByText('No se usó ninguna clase de tu paquete.')).toBeVisible();
      await expect(lista(page).getByText(/pasó a quien seguía/)).toHaveCount(0);
      await revisarAccesibilidad(page, SELECTOR_LISTA(page));
      await lista(page).getByRole('button', { name: 'Anotarme otra vez' }).click();
      await expect(lista(page).getByRole('heading', { name: 'Ya estás en la lista.' })).toBeVisible();
    });

    test('anotada en una clase con lugar libre: abre Elegir lugar y reserva', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, `/clase/${casos(ancho).libre}`);
      const p = esComputadora(page) ? page.getByRole('complementary', { name: 'Tu reserva' }) : page.getByRole('dialog');
      await p.getByRole('button', { name: /^Reservar el lugar \d+$/ }).click();
      await expect(page).toHaveURL(/\/hecha$/);
    });

    // Va al final: «Salir» saca una fila y luego las demás, hasta la última (Elena se queda sin filas).
    // C2 (3e): en celular el error va solo; mientras una fila trae su aviso de fallo, no sale «Te avisamos si se libera…».
    // La acción se corta antes de llegar (sin internet): no saca a nadie de la lista.
    test('Mis clases en celular: si «Salir» falla, el error va solo, sin el renglón de apoyo', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto || ancho !== 'cel', 'El renglón de apoyo solo está en celular');
      await visit(page, '/mis-clases');
      const apoyo = page.getByText('Te avisamos si se libera un lugar. Anotarte no usa clases.');
      await expect(apoyo).toBeVisible();
      await page.route('**/*', (route) => (route.request().method() === 'POST' && route.request().headers()['next-action'] !== undefined ? route.abort('internetdisconnected') : route.fallback()));
      await page.getByRole('button', { name: /^Salir de la lista de espera/ }).filter({ visible: true }).first().click();
      const fallo = page.getByRole('region', { name: 'Lista de espera' }).getByRole('alert');
      await expect(fallo).toHaveText('No pudimos sacarte de la lista. Revisa tu internet e inténtalo otra vez.');
      await expect(apoyo).toBeHidden();
      await page.unrouteAll();
    });

    test('Mis clases: sus filas están en «Lista de espera» y «Salir» la saca; con la última, el foco va al título de la página', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, '/mis-clases');
      await expect(page.getByRole('heading', { name: 'Lista de espera' }).filter({ visible: true })).toBeVisible();
      const salir = page.getByRole('button', { name: /^Salir de la lista de espera/ }).filter({ visible: true });
      const antes = await salir.count();
      expect(antes).toBeGreaterThanOrEqual(2);
      // A6: la acción espera a que la prueba la suelte, para ver el botón mientras sale.
      let soltar: () => void = () => undefined;
      const puerta = new Promise<void>((r) => (soltar = r));
      await page.route('**/*', async (route) => {
        if (route.request().method() !== 'POST' || route.request().headers()['next-action'] === undefined) return route.fallback();
        await puerta;
        await route.fallback();
      });
      const primera = salir.first();
      await primera.focus();
      await page.keyboard.press('Enter');
      // Mientras sale, es el mismo botón («Saliendo…», ocupado) y conserva el foco.
      const saliendo = page.getByRole('button', { name: 'Saliendo…' }).filter({ visible: true });
      await expect(saliendo).toBeFocused();
      await expect(saliendo).toHaveAttribute('aria-busy', 'true');
      soltar();
      await expect(salir).toHaveCount(antes - 1);
      // Al salir bien: el foco pasa al título del bloque y sale el aviso de «Listo» (4c, quinta página, grupo 5,
      // `h-av-lis-*`), que va en su región viva y lo dice el lector.
      await expect(page.getByRole('heading', { name: 'Lista de espera' }).filter({ visible: true })).toBeFocused();
      const listo = page.locator('[data-aviso]');
      await expect(listo).toHaveText('Listo: saliste de la lista.');
      await expect(page.getByRole('status').filter({ has: listo })).toHaveCount(1);
      await page.unroute('**/*');
      // A6 con la última fila: el bloque «Lista de espera» se va y el foco pasa al título de la página («Mis clases»).
      for (let n = await salir.count(); n > 1; n--) {
        await salir.first().click();
        await expect(salir).toHaveCount(n - 1);
      }
      // El aviso de las salidas de antes: la última tiene que poner uno nuevo (otro nodo en la región viva, que el lector
      // vuelve a leer), no dejar el mismo de antes.
      const anuncio = page.locator('[data-aviso]');
      const anuncioAntes = (await anuncio.elementHandle())!;
      await salir.first().focus();
      await page.keyboard.press('Enter');
      await expect(salir).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Lista de espera' })).toHaveCount(0);
      await expect(page.locator('#mis-clases-t')).toBeFocused();
      await expect.poll(() => anuncioAntes.evaluate((n) => n.isConnected), { message: 'la última salida pone un aviso nuevo' }).toBe(false);
      await expect(anuncio).toHaveText('Listo: saliste de la lista.');
    });
  });

  test.describe(`Se liberó tu lugar (${ancho})`, () => {
    test.describe.configure({ mode: 'serial' });
    test.use({ storageState: ancho === 'cel' ? OFERTA_CEL : OFERTA_COMPU });

    test('Mis clases: la oferta va arriba de todo, sin la ventana encima', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, '/mis-clases');
      await expect(page.getByRole('heading', { name: /^Se liberó tu lugar/ }).filter({ visible: true })).toHaveCount(2);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^Tomar mi lugar/ }).filter({ visible: true })).toHaveCount(2);
      await expect(page.getByRole('button', { name: /^No lo quiero/ }).filter({ visible: true })).toHaveCount(2);
      // D-63: ya no es otra tarjeta blanca. Sin fondo ni sombra, con la línea fina tierra al 45 % y el letrero en tierra;
      // en celular, la clase en un renglón chico con foto de 48 («Hoy · 7:00 PM»).
      const tarjeta = page.getByRole('article', { name: /^Se liberó tu lugar/ }).filter({ visible: true }).first();
      const look = await tarjeta.evaluate((a) => {
        const s = getComputedStyle(a);
        return { fondo: s.backgroundColor, linea: s.boxShadow, letrero: getComputedStyle(a.querySelector('h2')!).color, foto: a.querySelector('[aria-hidden].bg-\\(--a-sand\\)')?.getBoundingClientRect().width };
      });
      expect(look.fondo).toBe('rgba(0, 0, 0, 0)');
      expect(look.linea).toMatch(/inset/);
      expect(look.letrero).toBe('rgb(156, 84, 73)');
      expect(look.foto).toBe(48);
      if (ancho === 'cel') await expect(tarjeta.getByText(/^(Hoy|[A-Z][a-záé]{2} \d+) · \d+:\d\d [AP]M$/)).toBeVisible();
    });

    test('sale al abrir la app, con «1 de 2»; la ✕ deja el aviso que flota en el horario', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, '/');
      await expect(ventana(page).getByText('Lista de espera · 1 de 2')).toBeVisible();
      await expect(ventana(page).getByRole('timer').first()).toBeAttached();
      await revisarAccesibilidad(page, '[role="dialog"]');
      await ventana(page).getByRole('button', { name: 'Cerrar y decidir después' }).click();
      // Sale la segunda, ya sin «1 de 2»; se cierra también.
      await expect(ventana(page).getByText('Lista de espera', { exact: true })).toBeVisible();
      await ventana(page).getByRole('button', { name: 'Cerrar y decidir después' }).click();
      await expect(ventana(page)).toHaveCount(0);
      // Uno solo por los dos lugares, sin reloj ni ✕, y lleva a Mis clases. El foco va al título, no a la página entera.
      await expect(flota(page)).toContainText('Te esperan 2 lugares');
      await expect(page.locator('main h1, main h2').first()).toBeFocused();
      await expect(flota(page).getByRole('timer')).toHaveCount(0);
      await expect(flota(page).getByRole('button')).toHaveCount(0);
      await expect(page.getByRole('status').filter({ hasText: 'Te esperan 2 lugares' })).toHaveCount(1);
      await revisarAccesibilidad(page, '[data-aviso-oferta]');
      const verlos = flota(page).getByRole('link', { name: 'Verlos: tus 2 lugares, en Mis clases' });
      await verlos.click();
      await expect(page).toHaveURL(/\/mis-clases$/);
      await expect(flota(page)).toHaveCount(0);
    });

    // D-63: unos 8 segundos, una vez por oferta y por visita; espera con el cursor encima o el foco dentro (WCAG 2.2.1).
    test('el aviso que flota: se va solo a los 8 segundos, espera si lo está viendo y no se repite', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await page.clock.install({ time: new Date() });
      await visit(page, '/');
      for (let i = 0; i < 2; i++) await ventana(page).getByRole('button', { name: 'Cerrar y decidir después' }).click();
      const aviso = flota(page);
      await expect(aviso).toBeVisible();
      // Con el cursor encima no se va; al quitarlo, la cuenta sigue.
      await aviso.hover({ position: { x: 30, y: 20 } });
      await page.clock.fastForward(20_000);
      await expect(aviso).toBeVisible();
      await page.mouse.move(2, 400);
      // Con el foco dentro, tampoco.
      await aviso.getByRole('link').focus();
      await page.clock.fastForward(20_000);
      await expect(aviso).toBeVisible();
      await page.keyboard.press('Tab');
      // Le quedan casi los 8 s (antes del cursor corrió solo un momento): a los 7 sigue, al pasar de 8 se va.
      await page.clock.fastForward(7_000);
      await expect(aviso).toBeVisible();
      await page.clock.fastForward(1_500);
      await expect(aviso).toHaveCount(0);

      // No se repite al recargar ni al regresar al horario; el lugar sigue en Mis clases.
      await page.reload();
      await expect(page.locator('main h1, main h2').first()).toBeVisible();
      await page.clock.runFor(3_000);
      await expect(aviso).toHaveCount(0);
      // En la barra, con el punto, la liga dice también «Te espera un lugar» (4c, 6b).
      await page.getByRole('link', { name: /^Mis clases/ }).filter({ visible: true }).first().click();
      await expect(page.getByRole('button', { name: /^Tomar mi lugar/ }).filter({ visible: true })).toHaveCount(2);
      await page.getByRole('link', { name: 'Reservar', exact: true }).filter({ visible: true }).first().click();
      await expect(page).toHaveURL(/\/$/);
      await page.clock.runFor(3_000);
      await expect(aviso).toHaveCount(0);

      // Si llega una oferta nueva (aquí, una que todavía no se ha avisado), sale otra vez con las que siguen en pie.
      await page.evaluate(() => sessionStorage.removeItem(Object.keys(sessionStorage).find((k) => k.startsWith('luma-oferta-avisada:'))!));
      await page.reload();
      await expect(aviso).toContainText('Te esperan 2 lugares');
      // Y si vencen mientras lo ve (duran 4 horas), se va aunque el cursor esté encima.
      await aviso.hover({ position: { x: 30, y: 20 } });
      await page.clock.fastForward('04:10:00');
      await expect(aviso).toHaveCount(0);
    });

    // 4c, 6b (`e-pto-*`, aprobado el 2026-12-11): al irse solo, el aviso se encoge hacia «Mis clases» y ahí queda un punto
    // de 8 px en tierra con aro mientras la oferta siga en pie: no mientras el aviso está, sí al recargar, no al vencer.
    test('el aviso que flota se vuelve el punto de «Mis clases», que dura mientras la oferta siga en pie', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await page.clock.install({ time: new Date() });
      await visit(page, '/');
      const punto = page.locator('[data-punto-mis-clases]').filter({ visible: true });
      await expect(punto).toHaveCount(1);
      await expect(punto).toHaveCSS('opacity', '0');
      for (let i = 0; i < 2; i++) await ventana(page).getByRole('button', { name: 'Cerrar y decidir después' }).click();
      const aviso = flota(page);
      await expect(aviso).toBeVisible();
      await expect(punto).toHaveCSS('opacity', '0');
      await page.mouse.move(2, 400);
      await page.evaluate(() => {
        const w = window as unknown as { viajes: string[] };
        w.viajes = [];
        document.addEventListener('animationstart', (e) => w.viajes.push(e.animationName), true);
      });
      await page.clock.fastForward(8_500);
      await expect(aviso).toHaveCount(0);
      expect(await page.evaluate(() => (window as unknown as { viajes: string[] }).viajes)).toEqual(expect.arrayContaining(['a-oferta-al-punto', 'a-punto-nace']));
      await expect(punto).toHaveCSS('opacity', '1');
      await expect(page.getByRole('img', { name: 'Te espera un lugar' }).filter({ visible: true })).toHaveCount(1);
      const [fondo, aro] = await punto.evaluate((p) => [getComputedStyle(p).backgroundColor, getComputedStyle(p).boxShadow]);
      expect(fondo).toBe('rgb(156, 84, 73)');
      expect(aro).toMatch(/rgba\(178, 102, 90, 0\.24\) 0px 0px 0px 3px$/);

      // Dónde: en la barra, arriba a la derecha del ícono (9 de arriba, 8 del centro); en el menú, al final del renglón (6
      // antes de su relleno de 14) y, con el menú angosto, arriba a la derecha del ícono (8 de arriba, 6 del centro).
      const mis = page.getByRole('link', { name: /^Mis clases/ }).filter({ visible: true }).first();
      const cajas = async () => [(await punto.boundingBox())!, (await mis.boundingBox())!] as const;
      if (ancho === 'cel') {
        const [p, b] = await cajas();
        expect([p.width, p.height]).toEqual([8, 8]);
        expect(Math.round(p.y - b.y)).toBe(9);
        expect(Math.round(p.x - (b.x + b.width / 2))).toBe(8);
      } else {
        let [p, b] = await cajas();
        expect([p.width, p.height]).toEqual([8, 8]);
        expect(Math.round(b.x + b.width - (p.x + p.width))).toBe(20);
        expect(Math.abs(p.y + p.height / 2 - (b.y + b.height / 2))).toBeLessThanOrEqual(0.5);
        await page.setViewportSize({ width: 1100, height: 900 });
        [p, b] = await cajas();
        expect(Math.round(p.y - b.y)).toBe(8);
        expect(Math.round(p.x - (b.x + b.width / 2))).toBe(6);
        await page.setViewportSize({ width: 1440, height: 900 });
      }

      // Sigue al recargar (sin viaje: el aviso ya salió en esta visita) y se va al vencer (duran 4 horas a lo más).
      await page.reload();
      await expect(page.locator('main h1, main h2').first()).toBeVisible();
      await expect(punto).toHaveCSS('opacity', '1');
      await expect(aviso).toHaveCount(0);
      await page.clock.fastForward('04:10:00');
      await expect(punto).toHaveCSS('opacity', '0');
      await expect(page.getByRole('img', { name: 'Te espera un lugar' })).toHaveCount(0);
    });

    // 4c, 6b con la barra que se esconde (2 y 6b, aprobado el 2026-12-11): si la barra estaba escondida al bajar cuando el
    // aviso se va, regresa para recibir el punto (`PUNTO_LLEGA`), y el aviso viaja a donde queda el punto con la barra a la
    // vista, no a donde estaba escondida. Después se esconde como siempre.
    test('con la barra escondida al bajar, regresa para recibir el punto y el aviso viaja a donde queda', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      test.skip(ancho !== 'cel', 'La barra que se esconde es del celular');
      await page.setViewportSize({ width: 390, height: 844 });
      await page.clock.install({ time: new Date() });
      // En un día con clases que reservar, para que la página ruede: de noche hoy puede traer solo lo que ya pasó.
      await visit(page, `/?dia=${diaConLugar(0)}`);
      for (let i = 0; i < 2; i++) await ventana(page).getByRole('button', { name: 'Cerrar y decidir después' }).click();
      const aviso = flota(page);
      await expect(aviso).toBeVisible();
      const barra = page.getByRole('navigation', { name: 'Secciones' });
      const y = async () => (await barra.boundingBox())!.y;
      const y0 = await y();
      // Cuánto rueda el horario depende de la hora (lo que ya pasó se va) y de las letras: en Linux a las 9:15 son 314 px y a
      // media tarde en Windows 216. Hasta abajo la barra regresa (4c, grupo 13): las dos bajadas se quedan antes del fondo.
      const rueda = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
      expect(rueda, 'el horario rueda lo bastante para bajar dos veces sin tocar fondo').toBeGreaterThanOrEqual(60);
      const primero = Math.min(200, Math.round(rueda / 2));
      const segundo = Math.min(400, rueda - 12);
      // Baja la página: la barra se esconde (la lee en un cuadro de animación, que corre con el reloj).
      await page.mouse.move(2, 400);
      await page.evaluate((a) => window.scrollTo(0, a), primero);
      await page.clock.runFor(100);
      await expect.poll(y).toBeGreaterThanOrEqual(844);
      // El viaje: de dónde sale el aviso y cuánto se mueve, al empezar.
      await page.evaluate(() => {
        const w = window as unknown as { viaje?: { x: number; y: number; dx: number; dy: number } };
        document.addEventListener(
          'animationstart',
          (e) => {
            if (e.animationName !== 'a-oferta-al-punto') return;
            // Su caja sin la animación (`offset*` no cuenta el `transform`; el aviso es fijo): al dispararse ya pudo moverse un poco.
            const a = e.target as HTMLElement;
            const s = getComputedStyle(a);
            w.viaje = { x: a.offsetLeft + a.offsetWidth / 2, y: a.offsetTop + a.offsetHeight / 2, dx: parseFloat(s.getPropertyValue('--a-dx')), dy: parseFloat(s.getPropertyValue('--a-dy')) };
          },
          true,
        );
      });
      await page.clock.fastForward(8_500);
      await expect(aviso).toHaveCount(0);
      // La barra regresó a su lugar y el punto está en ella, a la vista.
      await expect.poll(y).toBe(y0);
      const punto = page.locator('[data-punto-mis-clases]').filter({ visible: true });
      await expect(punto).toHaveCSS('opacity', '1');
      const p = (await punto.boundingBox())!;
      expect(p.y + p.height).toBeLessThanOrEqual(844);
      // El aviso llegó al punto (al centro, con 1 px de redondeo), no a donde estaba con la barra escondida.
      const viaje = await page.evaluate(() => (window as unknown as { viaje?: { x: number; y: number; dx: number; dy: number } }).viaje);
      expect(viaje, 'el viaje empezó').toBeTruthy();
      expect(Math.abs(viaje!.x + viaje!.dx - (p.x + p.width / 2))).toBeLessThanOrEqual(1);
      expect(Math.abs(viaje!.y + viaje!.dy - (p.y + p.height / 2))).toBeLessThanOrEqual(1);
      // Después se esconde como siempre al bajar otra vez (sin llegar hasta abajo, donde regresaría).
      await page.evaluate((a) => window.scrollTo(0, a), segundo);
      await page.clock.runFor(100);
      await expect.poll(y).toBeGreaterThanOrEqual(844);
    });

    // 4c, 7 (`e-lib-clase-*`): con una clase abierta en la columna (de 372), el mismo aviso chico del horario, sin renglones
    // fijos con reloj, a 16 de la campana; bajo 1200 abraza su texto y se apagan las caritas de las coaches.
    test('con una clase abierta, el aviso chico junto a la columna de 372; bajo 1200 se apagan las caritas', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto || ancho !== 'compu', 'La clase abierta en la columna es de computadora');
      await visit(page, '/');
      for (let i = 0; i < 2; i++) await ventana(page).getByRole('button', { name: 'Cerrar y decidir después' }).click();
      await expect(flota(page)).toBeVisible();
      // Sale una vez por oferta y por visita: se olvida que ya salió, para verlo en la clase.
      await page.evaluate(() => {
        for (const k of Object.keys(sessionStorage)) if (k.startsWith('luma-oferta-avisada:')) sessionStorage.removeItem(k);
      });
      await abrirUnaClase(page);
      // También lo recuerda en memoria mientras la página no se recarga: se recarga para verlo en la clase.
      await page.reload();
      const aviso = flota(page);
      await expect(aviso).toContainText('Te esperan 2 lugares');
      await expect(page.getByRole('main').getByRole('link', { name: /^Verlo:/ })).toHaveCount(0);
      await aviso.hover({ position: { x: 30, y: 20 } });
      await expect.poll(() => aviso.evaluate((a) => a.getAnimations().every((x) => x.playState === 'finished'))).toBe(true);
      const caja = async (l: Locator) => (await l.boundingBox())!;
      const campana = page.getByRole('button', { name: /^Tus avisos/ }).filter({ visible: true });
      const titulo = page.getByRole('heading', { level: 1 }).getByText('Horario');
      const columna = page.getByRole('complementary', { name: 'Tu reserva' });
      const caritas = page.locator('[data-caritas]');
      for (const w of [1440, 1280, 1100, 1024]) {
        await page.setViewportSize({ width: w, height: 900 });
        await expect.poll(async () => (await caja(columna)).width, { message: `${w}: la columna de 372` }).toBe(372);
        // La columna ya mide 372, pero el renglón puede ir un cuadro atrás (las caritas se quitan al medir): se espera a que
        // el aviso llegue a su lugar.
        const hueco = async () => {
          const [a, c] = [await caja(aviso), await caja(campana)];
          return Math.round(c.x - (a.x + a.width));
        };
        await expect.poll(hueco, { message: `${w}: 16 px antes de la campana` }).toBe(16);
        const [a, t] = [await caja(aviso), await caja(titulo)];
        expect(t.x + t.width, `${w}: deja libre el título`).toBeLessThan(a.x);
        if (w >= 1200) {
          expect(a.width, `${w}: de 400`).toBe(400);
          // En su lugar (no `display: none` como bajo 1200). Desde que las apagadas salen del teclado (`visibility`), aquí no
          // se pide «a la vista»: donde el aviso las pisa se apagan (opacidad 0, como antes del cambio).
          await expect(caritas).toHaveCSS('display', 'flex');
        } else {
          expect(a.width, `${w}: abraza su texto`).toBeLessThan(400);
          await expect(caritas, `${w}: sin caritas mientras está`).toBeHidden();
        }
      }
    });

    // No se gasta sin que lo vea: con la página oculta (otra app u otra pestaña) o con una hoja abierta encima, no cuenta.
    test('el aviso que flota no cuenta con la página oculta ni con una hoja encima', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await page.clock.install({ time: new Date() });
      await visit(page, '/');
      for (let i = 0; i < 2; i++) await ventana(page).getByRole('button', { name: 'Cerrar y decidir después' }).click();
      const aviso = flota(page);
      await expect(aviso).toBeVisible();
      await page.mouse.move(2, 400);
      const visible = (si: boolean) =>
        page.evaluate((si) => {
          Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (si ? 'visible' : 'hidden') });
          document.dispatchEvent(new Event('visibilitychange'));
        }, si);
      // Sin la pausa, se iría al pasar los 20 s (su salida dura 0.2 s): se le da medio segundo antes de mirar.
      await visible(false);
      await page.clock.fastForward(20_000);
      await page.waitForTimeout(500);
      await visible(true);
      await expect(aviso).toBeVisible();
      // Una hoja encima (cualquier `role="dialog"`; se pone a mano para no gastar los avisos de la campana de Olga, que otras
      // pruebas leen): mientras está, tampoco cuenta.
      await page.evaluate(() => {
        const hoja = document.createElement('div');
        hoja.setAttribute('role', 'dialog');
        hoja.id = 'hoja-de-prueba';
        document.body.append(hoja);
      });
      await page.clock.fastForward(20_000);
      await page.waitForTimeout(500);
      await page.evaluate(() => document.getElementById('hoja-de-prueba')!.remove());
      await expect(aviso).toBeVisible();
      await page.clock.fastForward(9_000);
      await expect(aviso).toHaveCount(0);
    });

    // Con un menú abierto (`role="menu"`) tampoco cuenta. En celular, el de Coach tapa la mitad derecha del aviso, con «Verlo».
    test('el aviso que flota no cuenta con el menú de Coach abierto', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      test.skip(ancho !== 'cel', 'el menú de Coach es del celular');
      await page.clock.install({ time: new Date() });
      await visit(page, '/');
      for (let i = 0; i < 2; i++) await ventana(page).getByRole('button', { name: 'Cerrar y decidir después' }).click();
      const aviso = flota(page);
      await expect(aviso).toBeVisible();
      await page.getByRole('button', { name: 'Elegir coach' }).filter({ visible: true }).click();
      await expect(page.getByRole('menu', { name: 'Ver las clases de' })).toBeVisible();
      // Sin la pausa, se iría al pasar los 20 s (su salida dura 0.2 s): se le da medio segundo antes de mirar.
      await page.clock.fastForward(20_000);
      await page.waitForTimeout(500);
      await expect(aviso).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('menu')).toHaveCount(0);
      await page.mouse.move(2, 400);
      await expect(aviso).toBeVisible();
      await page.clock.fastForward(9_000);
      await expect(aviso).toHaveCount(0);
    });

    // Usuario, 2026-12-12 («si que se apaguen mientras está el anuncio»): en celular y tableta los botones de vista se apagan
    // y no responden al toque los 8 s del aviso; regresan al irse. Se toca la parte del botón que el aviso no tapa.
    test('el aviso que flota: los botones de vista apagados y sin responder al toque mientras está', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      test.skip(ancho !== 'cel', 'En computadora el aviso no apaga la vista');
      await page.setViewportSize({ width: 768, height: 1024 });
      await page.clock.install({ time: new Date() });
      // En un día con clases que reservar (de noche hoy puede traer solo lo que ya pasó).
      await visit(page, `/?vista=dia&dia=${diaConLugar(0)}`);
      for (let i = 0; i < 2; i++) await ventana(page).getByRole('button', { name: 'Cerrar y decidir después' }).click();
      const aviso = flota(page);
      await expect(aviso).toBeVisible();
      await page.mouse.move(2, 1000);
      // Apagados también salen de lo que lee el lector de pantalla: se buscan con `includeHidden`.
      const vista = page.locator('[data-titulo-horario]').filter({ visible: true }).getByRole('group', { name: 'Cómo ver las clases', includeHidden: true });
      const semana = vista.getByRole('button', { name: 'Ver la semana', includeHidden: true });
      await expect(vista).toHaveCSS('opacity', '0');
      await expect(vista).toHaveCSS('pointer-events', 'none');
      // Revisión de las tandas 4 y 5 de la 4c, punto 5: tampoco el teclado los alcanza (sin foco no hay Tab, Enter ni Espacio).
      await expect.poll(() => tomaElFoco(semana), { message: 'apagado, fuera del teclado' }).toBe(false);
      expect(await tomaElFoco(vista.getByRole('button', { name: 'Ver el día', includeHidden: true })), 'apagado, fuera del teclado').toBe(false);
      // Un punto de «Ver la semana» que el aviso no tapa: ahí, tocar no cambia nada (sin la regla, el toque llegaría al botón).
      // Con la página arriba el aviso puede taparlo entero; al bajarla, el renglón pasa por debajo y asoma. Si el día trae pocas
      // clases la página cabe a 768 × 1024 y no baja (el aviso, de 61 de alto, tapa entero el botón de 40): se le da aire abajo
      // para que siempre pueda bajar.
      await page.evaluate(() => (document.body.style.paddingBottom = '200px'));
      let libre: number[] | null = null;
      for (const baja of [0, 30, 60, 90, 120]) {
        await page.evaluate((y) => window.scrollTo(0, y), baja);
        await page.waitForTimeout(150);
        // Un punto al que llegaría el toque sin la regla: se prende un momento el botón para ver qué hay ahí.
        libre = await semana.evaluate((boton) => {
          const grupo = boton.parentElement!;
          grupo.style.pointerEvents = 'auto';
          // Sin su transición: con ella, `visibility` sigue en `hidden` hasta el cuadro siguiente.
          grupo.style.transition = 'none';
          grupo.style.visibility = 'visible';
          const { x, y, width, height } = boton.getBoundingClientRect();
          try {
            for (let fy = 0.2; fy < 0.9; fy += 0.1)
              for (let fx = 0.2; fx < 0.9; fx += 0.1) {
                const [px, py] = [x + width * fx, y + height * fy];
                if (document.elementFromPoint(px, py)?.closest('button') === boton) return [px, py];
              }
            return null;
          } finally {
            grupo.style.pointerEvents = '';
            grupo.style.visibility = '';
            grupo.style.transition = '';
          }
        });
        if (libre) break;
      }
      expect(libre, 'una parte del botón queda fuera del aviso').not.toBeNull();
      const [x, y] = libre!;
      // Desde aquí la vista puede cambiar (y se guarda como la suya): pase lo que pase, al final se deja otra vez en Día
      // para las pruebas que siguen, que abren por día.
      try {
        await page.mouse.click(x, y);
        await page.waitForTimeout(300);
        await expect(semana).toHaveAttribute('aria-pressed', 'false');
        await expect(page).not.toHaveURL(/vista=semana/);
        // Al irse el aviso regresan y responden.
        await page.clock.fastForward(9_000);
        await expect(aviso).toHaveCount(0);
        await expect(vista).toHaveCSS('opacity', '1');
        await expect(vista).toHaveCSS('pointer-events', 'auto');
        expect(await tomaElFoco(semana), 'de regreso, con el teclado').toBe(true);
        await page.mouse.click(x, y);
        await expect(semana).toHaveAttribute('aria-pressed', 'true');
      } finally {
        // Con el aviso todavía encima los botones no responden: primero se deja que se vaya.
        if (await aviso.count()) await page.clock.fastForward(9_000);
        await expect(aviso).toHaveCount(0);
        const dia = vista.getByRole('button', { name: 'Ver el día' });
        if ((await dia.getAttribute('aria-pressed')) !== 'true') {
          await Promise.all([
            page.waitForResponse((r) => r.request().method() === 'POST' && r.request().headers()['next-action'] !== undefined),
            dia.click(),
          ]);
        }
        await expect(dia).toHaveAttribute('aria-pressed', 'true');
      }
    });

    // Con «reducir movimiento» entra y se va sin animarse.
    test('el aviso que flota con «reducir movimiento»: sin animación al entrar ni al irse', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.clock.install({ time: new Date() });
      await visit(page, '/');
      for (let i = 0; i < 2; i++) await ventana(page).getByRole('button', { name: 'Cerrar y decidir después' }).click();
      const aviso = flota(page);
      await expect(aviso).toBeVisible();
      expect(await aviso.evaluate((a) => a.getAnimations().length), 'al entrar').toBe(0);
      await page.mouse.move(2, 400);
      // Al irse no hay animación de salida: se quita en cuanto pasan los 8 s, sin esperar a que termine.
      await page.clock.fastForward(8_500);
      await expect(aviso).toHaveCount(0, { timeout: 500 });
      // Y el punto de «Mis clases» aparece sin viaje (4c, 6b).
      const punto = page.locator('[data-punto-mis-clases]').filter({ visible: true });
      await expect(punto).toHaveCSS('opacity', '1');
      expect(await punto.evaluate((p) => p.getAnimations().length)).toBe(0);
    });

    // Dónde va (`.gc-al` de mas-3e-c.css): no tapa el título ni la campana en computadora, ni la cabecera en celular. Con la
    // tira larga (D1; bloque 14, B3 y B4, versión 1797213017-de82), en computadora se apagan la vista, «Hoy» con las caritas
    // y, a 1024 y 1280, el mes (por ancho, no por mes); a 1440 el mes se queda. «Horario» y la campana, siempre a la vista.
    test('el aviso que flota: su lugar en cada ancho', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      // En un día con clases que reservar, para que en celular la página baje: de noche hoy puede traer solo lo que ya pasó.
      await visit(page, `/?dia=${diaConLugar(0)}`);
      for (let i = 0; i < 2; i++) await ventana(page).getByRole('button', { name: 'Cerrar y decidir después' }).click();
      const aviso = flota(page);
      await aviso.hover({ position: { x: 30, y: 20 } });
      // A que termine de entrar.
      await expect.poll(() => aviso.evaluate((a) => a.getAnimations().every((x) => x.playState === 'finished'))).toBe(true);
      const caja = async (l: Locator) => (await l.boundingBox())!;
      const renglon = page.locator('[data-titulo-horario]').filter({ visible: true });
      const titulo = renglon.locator('p[data-apaga-con-aviso~="flota"]');
      if (ancho === 'cel') {
        // 4c, 7 (`g-cel-*`): el aviso no cambia de medidas; el renglón del título (título, etiqueta y botones de vista) se
        // apaga mientras está, para que no asome a su izquierda, y la campana sigue encendida, a 20 px.
        // Apagados salen de lo que lee el lector de pantalla: se buscan con `includeHidden`.
        const vista = renglon.getByRole('group', { name: 'Cómo ver las clases', includeHidden: true });
        // En celular la campana es una liga a Tus avisos.
        const campana = page.getByRole('link', { name: /^Tus avisos/ }).filter({ visible: true });
        await expect(titulo).toHaveCSS('opacity', '0');
        await expect(vista).toHaveCSS('opacity', '0');
        await expect(campana).toHaveCSS('opacity', '1');
        for (const [w, x, mide] of [[360, 20, 320], [390, 20, 350], [768, 124, 520]]) {
          await page.setViewportSize({ width: w, height: 800 });
          await expect.poll(async () => (await caja(aviso)).width).toBe(mide);
          expect(await caja(aviso)).toMatchObject({ x, y: 80 });
          const c = await caja(campana);
          expect(Math.round((await caja(aviso)).y - (c.y + c.height)), `${w}: a 20 de la campana`).toBe(20);
        }
        // Va fijo a la pantalla: con la página bajada sigue a 80 de arriba.
        await page.setViewportSize({ width: 390, height: 500 });
        await page.mouse.wheel(0, 300);
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
        expect((await caja(aviso)).y, 'con la página bajada').toBe(80);
        return;
      }
      // 4c, 5 (`g-150-*-100-*`): en computadora es parte del renglón del título; con la letra normal queda donde se aprobó.
      const campana = page.getByRole('button', { name: /^Tus avisos/ }).filter({ visible: true });
      // Si va la tira larga lo dicen los datos (horario.json), no la pantalla, y la pantalla debe coincidir: así la rama no
      // cambia con la hora a la que se corre (regla 5).
      const conTira = conTiraLarga();
      await (conTira ? expect(renglon).toHaveAttribute('data-tira', '') : expect(renglon).not.toHaveAttribute('data-tira'));
      for (const [w, x] of [[1024, 244], [1280, 408], [1440, 568]]) {
        await page.setViewportSize({ width: w, height: 900 });
        await expect.poll(async () => Math.round((await caja(campana)).x - (await caja(aviso)).x - 400), { message: `${w}: 16 px antes de la campana` }).toBe(16);
        const a = await caja(aviso);
        // Al centro del renglón: y 51.7 en el dibujo (`_sal-v4`), de 52 a 100.
        expect([a.width, a.height, Math.round(a.y)], `${w}: 400 × 48 a 52 de arriba`).toEqual([400, 48, 52]);
        expect(Math.round(a.x), `${w}: en x ${x}`).toBe(x);
        await expect(campana, `${w}: la campana, a la vista`).toHaveCSS('opacity', '1');
        if (conTira) {
          await expect(renglon.getByRole('heading', { name: 'Horario' }), `${w}: «Horario» se queda`).toHaveCSS('opacity', '1');
          await expect(renglon.locator('[data-apaga-con-aviso~="vista-tira"]'), `${w}: la vista se apaga`).toHaveCSS('opacity', '0');
          await expect(renglon.locator('[data-apaga-con-aviso~="hoy-tira"]'), `${w}: «Hoy» y las caritas se apagan`).toHaveCSS('opacity', '0');
          if (w !== 1440) {
            await expect(titulo, `${w}: el mes se apaga`).toHaveCSS('opacity', '0');
            continue;
          }
        }
        // A 8 o más del título y de la etiqueta de la semana (a 1024, 10.5 px; con la tira, el mes a 1440), que no se apagan.
        const t = await caja(titulo);
        expect(a.x - (t.x + t.width), `${w}: deja libre el título`).toBeGreaterThanOrEqual(8);
        await expect(titulo).toHaveCSS('opacity', '1');
      }
    });

    // 4c, 6 (`g-baja-*`, aprobado el 2026-12-11): con la página bajada el aviso se va con el renglón del título; nunca queda
    // sobre los días ni sobre las clases y, ya fuera de la pantalla, no regresa. Sus 8 s siguen corriendo aunque no se vea
    // y al acabar nace el punto de «Mis clases».
    test('el aviso que flota con la página bajada: se va con el título, nunca sobre los días, y sus 8 s siguen', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto || ancho !== 'compu', 'En celular va fijo a la pantalla (arriba)');
      await page.setViewportSize({ width: 1280, height: 420 });
      await page.clock.install({ time: new Date() });
      // En un día con clases que reservar, para que la página baje 600: de noche hoy puede traer solo lo que ya pasó.
      await visit(page, `/?dia=${diaConLugar(0)}`);
      for (let i = 0; i < 2; i++) await ventana(page).getByRole('button', { name: 'Cerrar y decidir después' }).click();
      const aviso = flota(page);
      await expect(aviso).toBeVisible();
      await page.mouse.move(2, 400);
      // A que termine de entrar: mientras baja sus 12 px, lo medido antes de bajar la página no es su lugar (con la máquina
      // cargada, la CI medía a media entrada y la cuenta no cuadraba con la de después).
      await expect.poll(() => aviso.evaluate((a) => a.getAnimations().every((x) => x.playState === 'finished'))).toBe(true);
      const renglon = page.locator('[data-titulo-horario]').filter({ visible: true });
      const dias = page.getByRole('group', { name: 'Días' });
      const medir = () =>
        Promise.all([aviso, renglon, dias].map(async (l) => (await l.boundingBox())!)).then(([a, r, d]) => ({ a, r, d }));
      const antes = await medir();
      for (const baja of [77, 140, 214, 600]) {
        await page.evaluate((y) => window.scrollTo(0, y), baja);
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
        const { a, r, d } = await medir();
        // Con el renglón: lo que bajó la página es lo que subió el aviso.
        expect(Math.round(a.y - r.y), `${baja}: con el renglón`).toBe(Math.round(antes.a.y - antes.r.y));
        expect(a.y + a.height, `${baja}: nunca sobre los días`).toBeLessThanOrEqual(d.y);
      }
      // Ya solo se ven las clases: el aviso no regresa arriba.
      expect((await aviso.boundingBox())!.y + 48, 'fuera de la pantalla').toBeLessThanOrEqual(0);
      // Los 8 s siguen corriendo sin verse: se va y nace el punto, sin esperar a que suba.
      await page.clock.fastForward(8_500);
      await expect(aviso).toHaveCount(0);
      await expect(page.locator('[data-punto-mis-clases]').filter({ visible: true })).toHaveCSS('opacity', '1');
      await page.setViewportSize({ width: 1440, height: 900 });
    });

    // C8 (espera-12, DESIGN_RULES §6): a 360 «Tu lugar te espera» se encimaba con la hora (y con «10:00 AM», más). En la
    // tarjeta angosta cede primero el ícono y, si aún no cabe, el texto baja a dos renglones; la hora no se toca.
    test('por día a 360: la hora y «Tu lugar te espera» no se enciman, ni con «10:00»; a 390 con su ícono', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto || ancho !== 'cel', 'La tarjeta de celular');
      await visit(page, '/');
      for (let i = 0; i < 2; i++) await ventana(page).getByRole('button', { name: 'Cerrar y decidir después' }).click();
      const dias = page.getByRole('group', { name: 'Días' }).getByRole('button');
      const tarjeta = page.getByRole('main').locator(`a[href^="/clase/${casos(ancho).oferta}"]`).filter({ visible: true, hasNotText: /^Verlo$/ });
      for (let i = 0, n = await dias.count(); i < n && !(await tarjeta.count()); i++) {
        await dias.nth(i).click();
        await expect(dias.nth(i)).toHaveAttribute('aria-pressed', 'true');
      }
      const estado = tarjeta.getByText('Tu lugar te espera').filter({ visible: true });
      /** Del final de la hora al principio de lo escrito del estado (con `Range`: la letra, no su caja). */
      const aire = (hora?: string) =>
        tarjeta.evaluate((a, h) => {
          const hora = a.querySelector('span.tabular-nums')!;
          if (h) hora.firstChild!.textContent = h;
          const texto = [...a.querySelectorAll('span')].find((s) => s.checkVisibility() && s.textContent === 'Tu lugar te espera')!;
          const caja = (n: Node) => { const r = document.createRange(); r.selectNodeContents(n); return [...r.getClientRects()]; };
          return Math.min(...caja(texto).map((r) => r.left)) - Math.max(...caja(hora).map((r) => r.right));
        }, hora);
      await expect(estado.locator('svg')).toBeVisible();
      expect(await aire()).toBeGreaterThanOrEqual(12);
      await page.setViewportSize({ width: 360, height: 800 });
      await expect(estado.locator('svg')).toBeHidden();
      expect(await aire()).toBeGreaterThanOrEqual(12);
      expect(await aire('10')).toBeGreaterThanOrEqual(12);
    });

    test('en «cambiar de clase» no hay lista de espera ni el aviso que flota (aunque lo haya cerrado)', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      const { cambiar, llena, llenaDia } = casos(ancho);
      // Cierra las dos ventanas: en el horario de inicio sale el aviso que flota.
      await visit(page, '/');
      for (let i = 0; i < 2; i++) await ventana(page).getByRole('button', { name: 'Cerrar y decidir después' }).click();
      await expect(flota(page)).toBeVisible();
      // En Cambiar, el día de la clase llena de Elena: la clase llena no se toca ni dice «Lista de espera».
      await visit(page, `/mis-clases/cambiar/${cambiar}?dia=${llenaDia}`);
      const main = page.getByRole('main');
      await expect(main.locator(`a[href^="/mis-clases/cambiar/${cambiar}/"]`).filter({ visible: true }).first()).toBeVisible();
      await expect(main.locator(`a[href*="${llena}"]`)).toHaveCount(0);
      await expect(main.getByText('Lista de espera')).toHaveCount(0);
      await expect(flota(page)).toHaveCount(0);
      await expect(ventana(page)).toHaveCount(0);
    });

    // DESIGN_RULES §6 (decisiones del 2026-12-05): en la semana de computadora el ícono de «Te espera» sale solo si cabe
    // con 3 px de aire después del contorno. La semana de prueba trae siete columnas (scripts/e2e-prepare.ts pone una clase
    // el domingo que viene; con CAPTURAS no), el caso más justo: la celda mide 86 px a 1440 (83.7 antes del tope de 1208 del armazón de la 4c) y también a 1425 (1440 en
    // Windows con la barra de desplazamiento clásica); 63.1 a 1280, solo la letra, que sigue a 13 px. Con seis columnas la
    // celda mide más (99 a 1440, 89.3 a 1366): el barrido de anchos lo cubre. Si a 1440 cabe depende de la letra del aparato:
    // «Te espera» mide 55.6 px en Windows (cabe, con ícono) y 61 en Linux, que redondea cada letra a píxeles enteros (no
    // cabe: solo la letra). La prueba pide lo que diga la regla con la palabra medida ahí mismo, en los dos sentidos: con
    // ícono si cabe y sin él si no.
    test('la semana de computadora: «Te espera» con su ícono solo si cabe con aire (a 1440 y 1425 según la letra) y solo la letra a 1280', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto || ancho !== 'compu', 'Solo la semana de computadora');
      await visit(page, '/');
      for (let i = 0; i < 2; i++) await ventana(page).getByRole('button', { name: 'Cerrar y decidir después' }).click();
      await conLaSemana(page, async (semana) => {
        const celda = semana.locator(`a[href^="/clase/${casos(ancho).oferta}"]`);
        await expect(celda.getByText('Te espera')).toBeVisible();
        // Las siete columnas (un día por <b> en la cabecera). Con CAPTURAS no hay clase en domingo: van seis.
        if (!process.env.CAPTURAS) {
          await expect(semana.locator('b')).toHaveCount(7);
          expect((await celda.boundingBox())!.width).toBeCloseTo(86, 0);
        }
        for (const width of [1440, 1425]) {
          await page.setViewportSize({ width, height: 900 });
          const { cabe, cuenta } = await teEsperaCabe(celda);
          test.info().annotations.push({ type: `«Te espera» a ${width}`, description: cuenta });
          await expect(celda.locator('svg'), `a ${width}: ${cuenta}`).toBeVisible({ visible: cabe });
        }
        await page.setViewportSize({ width: 1280, height: 900 });
        await expect(celda.locator('svg')).toBeHidden();
        await expect(celda.getByText('Te espera')).toBeVisible();
        await expect(celda.getByText('Te espera')).toHaveCSS('font-size', '13px');
        for (const width of ANCHOS_SEMANA) {
          await page.setViewportSize({ width, height: 900 });
          expect(await iconosApretados(semana), `a ${width}`).toEqual([]);
        }
        expect(await barrido(celda)).toEqual([]);
        // «Tuya»: la reserva de Olga en `anotada` (su palomita entra en la misma regla).
        expect(await barrido(semana.locator('span:has(> svg.lucide-check)').first())).toEqual([]);
      });
    });

    // D-31 (ELECCIONES-2E §11): con celdas de menos de 63 px toda la semana va con la forma del celular (número, raya, punto
    // y solo el ícono), con su leyenda y la explicación sin su primera frase; con 63 o más, las palabras. La leyenda la
    // decide el ancho del cuadro y las celdas el suyo: tienen que cambiar juntas en todos los anchos.
    test('la semana a 1024 y 1200: con celdas angostas, la forma del celular con su leyenda; cambia junto con la leyenda', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto || ancho !== 'compu', 'Solo la semana de computadora');
      await visit(page, '/');
      for (let i = 0; i < 2; i++) await ventana(page).getByRole('button', { name: 'Cerrar y decidir después' }).click();
      await conLaSemana(page, async (semana) => {
        const celda = semana.locator(`a[href^="/clase/${casos(ancho).oferta}"]`);
        const tuya = semana.locator('span:has(> svg.lucide-check)').first();
        for (const width of [1024, 1200]) {
          await page.setViewportSize({ width, height: 900 });
          expect((await celda.boundingBox())!.width, `celda a ${width}`).toBeLessThan(63);
          await expect(celda.locator('svg')).toBeVisible();
          await expect(celda.getByText('Te espera')).toBeHidden();
          await expect(tuya.locator('svg')).toBeVisible();
          await expect(tuya.getByText('Tuya')).toBeHidden();
          // Ninguna palabra de computadora en las celdas: ni «lugares» ni «Llena».
          await expect(semana.getByText(/lugares$/).filter({ visible: true })).toHaveCount(0);
          await expect(semana.getByText('Llena', { exact: true }).filter({ visible: true })).toHaveCount(0);
          // El número en Young Serif de 16 px.
          const numero = semana.locator('a span').filter({ hasText: /^\d$/, visible: true }).first();
          await expect(numero).toHaveCSS('font-size', '16px');
          await expect(semana.getByText('Tu lugar te espera')).toBeVisible();
          await expect(semana.getByText(/^El número dice cuántos lugares quedan/)).toBeVisible();
          await expect(semana.getByText(/^Toca una clase/).filter({ visible: true })).toHaveCount(0);
          expect(await iconosApretados(semana), `a ${width}`).toEqual([]);
        }
        for (const width of ANCHOS_SEMANA) {
          await page.setViewportSize({ width, height: 900 });
          const angosta = (await celda.boundingBox())!.width < 63;
          await expect(celda.getByText('Te espera'), `celda a ${width}`).toBeVisible({ visible: !angosta });
          await expect(semana.getByText('Tu lugar te espera'), `leyenda a ${width}`).toBeVisible({ visible: angosta });
          await expect(semana.getByText('Toca una clase llena para anotarte en su lista de espera.'), `nota a ${width}`).toBeVisible({ visible: !angosta });
        }
        // Los umbrales del cuadro (globals.css): 64 + n × 71 de ancho interior, 490 con 6 días y 561 con 7. Los datos de
        // prueba en domingo siempre dan 7 columnas; aquí se fija el ancho interior (contorno 2 + 32 de relleno) y los días.
        await page.setViewportSize({ width: 1440, height: 900 });
        for (const [dias, umbral] of [['6', 490], ['7', 561]] as const) {
          for (const interior of [umbral - 1, umbral]) {
            await semana.evaluate((s, [d, w]) => { s.dataset.dias = d; s.style.width = `${w + 34}px`; }, [dias, interior] as const);
            await expect(semana.getByText('Tu lugar te espera'), `${dias} días, ${interior} px`).toBeVisible({ visible: interior < umbral });
            await expect(celda.getByText('Te espera'), `${dias} días, ${interior} px`).toBeVisible({ visible: interior >= umbral });
          }
        }
        await semana.evaluate((s) => { s.style.width = ''; });
      });
    });

    // G32: con dos coaches en un turno, bajo las dos caritas va «Dos» con la forma del celular (también en computadora con
    // celdas de menos de 63 px, donde los nombres se cortaban: «Andre…»); con palabras, los nombres si caben enteros y si no,
    // «Dos» (a 1280 «Andrea y Mary» no cabe). Nunca cortados. El lector oye los nombres a todos los anchos.
    test('dos coaches en un turno: «Dos» a 1024 y 1200, sus nombres a 1440 y nunca cortados', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto || ancho !== 'compu', 'Solo la semana de computadora');
      await visit(page, '/');
      for (let i = 0; i < 2; i++) await ventana(page).getByRole('button', { name: 'Cerrar y decidir después' }).click();
      await conLaSemana(page, async (semana) => {
        const celda = semana.locator(`a[href^="/clase/${casos(ancho).oferta}"]`);
        const dos = semana.locator('small').filter({ has: page.locator('.sr-only', { hasText: / y / }) });
        await expect(dos, 'algún turno con dos coaches').not.toHaveCount(0);
        /** Lo que se ve bajo las caritas (sin el texto del lector) y si cabe sin cortarse. */
        const visto = () =>
          dos.evaluateAll((els) =>
            els.map((s) => {
              const v = [...s.children].find((x) => !x.classList.contains('sr-only') && getComputedStyle(x).display !== 'none') as HTMLElement | undefined;
              return { texto: v?.textContent ?? '', lector: s.querySelector('.sr-only')!.textContent!, cortado: s.scrollWidth > s.clientWidth + 0.5 };
            }),
          );
        for (const width of ANCHOS_SEMANA) {
          await page.setViewportSize({ width, height: 900 });
          // La celda vuelve a medir sus nombres al cambiar de ancho (ResizeObserver): se le dan dos cuadros.
          await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
          const angosta = (await celda.boundingBox())!.width < 63;
          // Con siete columnas. A 1100 ya van las palabras: la columna derecha del menú angosto mide 280 (D-63).
          if (width === 1024 || width === 1200) expect(angosta, `celdas angostas a ${width}`).toBe(true);
          if (width === 1100) expect(angosta, `con palabras a ${width}`).toBe(false);
          const vistos = await visto();
          for (const { texto, lector, cortado } of vistos) {
            expect(lector, `el lector a ${width}`).toMatch(/^\S+ y \S+$/);
            if (angosta) expect(texto, `bajo las caritas a ${width}`).toBe('Dos');
            else expect([lector, 'Dos'], `bajo las caritas a ${width}`).toContain(texto);
            expect(cortado, `«${texto}» cortado a ${width}`).toBe(false);
          }
          if (width === 1440) expect(vistos.some((v) => v.texto === v.lector), 'algún turno con sus nombres a 1440').toBe(true);
        }
      });
    });

    // D-31: el boleto «Se liberó tu lugar» de menos de 580 px lleva «No lo quiero» debajo de «Tomar mi lugar», al centro de
    // una columna de 172 px a lo más, y conserva su forma y sus 142 px. Con 580 o más, lado a lado.
    test('Mis clases a 1024 y 1200: «No lo quiero» bajo «Tomar mi lugar»; a 1280 y 1440, lado a lado', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto || ancho !== 'compu', 'Solo el boleto de computadora');
      await visit(page, '/mis-clases');
      const boleto = page.getByRole('article', { name: /^Se liberó tu lugar/ }).filter({ visible: true }).first();
      const tomar = boleto.getByRole('button', { name: /^Tomar mi lugar/ });
      const no = boleto.getByRole('button', { name: /^No lo quiero/ });
      for (const width of [1024, 1200, 1280, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const b = (await boleto.boundingBox())!;
        const t = (await tomar.boundingBox())!;
        const n = (await no.boundingBox())!;
        // C2 (3e): con menos de 640 px de boleto, «Hoy 30» baja a su renglón y el punto se quita; con más, un renglón.
        const titulo = boleto.locator('h2');
        // Se cuentan los renglones del texto, nodo por nodo: un rango sobre todo el título también trae la caja del
        // `<span>` que baja como bloque, cuya orilla queda 1.5 px arriba de su letra (renglón de 18 con letra de 12) y
        // se contaba como un renglón más.
        const renglones = await titulo.evaluate((h) => {
          const arriba = new Set<number>();
          const nodos = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
          for (let n = nodos.nextNode(); n; n = nodos.nextNode()) {
            const r = document.createRange();
            r.selectNodeContents(n);
            for (const q of r.getClientRects()) if (q.width > 0) arriba.add(Math.round(q.top));
          }
          return arriba.size;
        });
        const punto = await titulo.locator('span').nth(1).isVisible();
        expect([renglones, punto], `el letrero a ${width} (boleto de ${b.width})`).toEqual(b.width < 640 ? [2, false] : [1, true]);
        if (b.width < 580) {
          expect(n.y, `debajo a ${width}`).toBeGreaterThanOrEqual(t.y + t.height - 0.5);
          expect(Math.abs(n.x + n.width / 2 - (t.x + t.width / 2)), `al centro a ${width}`).toBeLessThan(1);
          const columna = (await tomar.locator('xpath=../..').boundingBox())!;
          expect(columna.width, `columna a ${width}`).toBeLessThanOrEqual(172);
          // Conserva su alto: el de la columna de la hora con el título en dos renglones (a 1440 cabe en uno y mide 124).
          expect(b.height, `alto a ${width}`).toBeCloseTo(142, 0);
        } else {
          expect(Math.abs(n.y + n.height / 2 - (t.y + t.height / 2)), `lado a lado a ${width}`).toBeLessThan(1);
          expect(n.x, `a la derecha a ${width}`).toBeGreaterThan(t.x + t.width);
        }
      }
    });

    test('«No lo quiero» en la clase la saca de la lista y regresa al horario', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, `/clase/${casos(ancho).noLoQuiero}`);
      // Detrás de la ventana ya no van los renglones fijos con reloj (4c, `e-lib-*`); el aviso chico de su otro lugar espera
      // mientras la ventana está encima.
      await expect(ventana(page)).toBeVisible();
      await expect(page.locator('main').getByRole('link', { name: /^Verlo:/, includeHidden: true })).toHaveCount(0);
      await expect(flota(page)).toHaveCount(0);
      await ventana(page).getByRole('button', { name: 'No lo quiero' }).click();
      await expect(page).not.toHaveURL(/\/clase\//);
      // Queda una sola oferta: el aviso del layout la enseña, ya sin «1 de 2».
      await expect(ventana(page).getByText('Lista de espera', { exact: true })).toBeVisible();
    });

    test('la ✕ en la clase se recuerda: al llegar al horario sale el aviso que flota, con «Verlo»', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, `/clase/${casos(ancho).oferta}`);
      await ventana(page).getByRole('button', { name: 'Cerrar y decidir después' }).click();
      await expect(page).not.toHaveURL(/\/clase\//);
      await expect(ventana(page)).toHaveCount(0);
      await expect(flota(page)).toContainText('Se liberó tu lugar');
      await expect(page.locator('main h1, main h2').first()).toBeFocused();
      await flota(page).getByRole('link', { name: /^Verlo: tu lugar/ }).click();
      await expect(page).toHaveURL(new RegExp(`/clase/${casos(ancho).oferta}$`));
      await expect(ventana(page)).toBeVisible();
    });

    test('«Tomar mi lugar» lleva a la reserva hecha', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, `/clase/${casos(ancho).oferta}`);
      await ventana(page).getByRole('button', { name: 'Tomar mi lugar' }).click();
      await expect(page).toHaveURL(/\/hecha$/);
    });
  });

  // G23 con la salida B (2026-12-05): con su lugar liberado y sin clases para ese día, el renglón de por qué va bajo los
  // botones. En computadora, sin «Ver paquetes», dentro de la columna de los botones: parte ahí si no cabe y nunca tapa
  // «Con <coach>», la hora ni el reloj. En celular conserva su liga. Inés solo mira: la comparten los dos anchos.
  test.describe(`Se liberó tu lugar, sin clases para ese día (${ancho})`, () => {
    test.use({ storageState: OFERTA_SIN });

    // G17: «Ver paquetes» en la ventana, compra y vuelve. Si vuelve con «atrás» cuando el lugar ya venció, Next pinta el
    // horario con lo que guardó (el `ahora` de la primera carga): el reloj no debe creer que sigue en esa hora.
    test('al regresar con «atrás» después de que venció, el aviso que flota no sale', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await page.clock.install({ time: new Date() });
      await visit(page, '/');
      await ventana(page).getByRole('link', { name: 'Ver paquetes' }).click();
      await expect(page).toHaveURL(/\/paquetes$/);
      await expect(flota(page)).toHaveCount(0);
      // Las ofertas duran 4 horas a lo más.
      await page.clock.fastForward('04:10:00');
      await page.goBack();
      await expect(page).toHaveURL(/\/$/);
      await expect(page.locator('main h1, main h2').first()).toBeVisible();
      await page.clock.runFor(2_000);
      await expect(flota(page)).toHaveCount(0);
      await expect(ventana(page)).toHaveCount(0);
    });

    // Lectura 24: el reloj llega a cero con la ventana abierta y queda «Se acabó el tiempo». Su apoyo es un renglón, «No se
    // usó ninguna clase de tu paquete.», en todos los anchos (hoja de celular, ventana de tableta y de computadora), como la
    // hoja de la lista (lo pidió el usuario el 2026-12-12, tras comparar la tanda 5 de la 4c). Solo mira: el servidor no
    // adelanta su hora.
    test('el reloj en cero con la ventana abierta: «Se acabó el tiempo», con un solo renglón en todos los anchos', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      const anchos = esComputadora(page) ? [{ width: 1440, height: 900 }, { width: 1024, height: 900 }] : [{ width: 390, height: 844 }, { width: 768, height: 1024 }];
      await page.clock.install({ time: new Date() });
      await visit(page, '/');
      await expect(ventana(page)).toBeVisible();
      // Las ofertas duran 4 horas a lo más.
      await page.clock.fastForward('04:10:00');
      const fin = page.getByRole('dialog', { name: /^Se acabó el tiempo/ });
      const apoyo = fin.getByText('No se usó ninguna clase de tu paquete.');
      for (const tam of anchos) {
        await page.setViewportSize(tam);
        await expect(fin, `${tam.width}: «Se acabó el tiempo»`).toBeVisible();
        await expect(apoyo, `${tam.width}: el apoyo`).toBeVisible();
        await expect(fin.getByText(/pasó a quien seguía/), `${tam.width}: sin «Ese lugar pasó a quien seguía en la lista.»`).toHaveCount(0);
        // Y en un solo renglón.
        const alto = await apoyo.evaluate((e) => parseFloat(getComputedStyle(e).lineHeight) || parseFloat(getComputedStyle(e).fontSize) * 1.5);
        expect((await apoyo.boundingBox())!.height, `${tam.width}: en un renglón`).toBeLessThanOrEqual(alto + 1);
      }
    });

    // Con la letra al 150 % la hora del aviso de computadora no cabe junto al título: baja de renglón, sin el «·», y «Verlo»
    // no la tapa. El aviso sigue de 400 de ancho (de 400 × 78: el título va en rem y crece con la letra, decidido por el
    // usuario el 2026-12-13; con la letra normal, 400 × 72), a 16 de la campana (de 66) y dentro de su columna (4c, 5,
    // `g-150-*-150-*`, aprobado el 2026-12-11). A 1024 y 1280 tapa el renglón de arriba: se apaga solo la etiqueta de la semana y «Horario»
    // se queda a la vista junto a las caritas; a 1440 cabe junto al título, pero pisa las caritas: se apagan en 150 ms y
    // regresan al irse (sexta página, grupo 7, `i-150-*`, aprobado el 2026-12-12). Con la tira larga (D1; bloque 14, B4) va
    // en dos renglones también a 1440: el aviso tapa solo el de arriba y se apagan la vista y el mes (a 1440 el mes cabe y
    // se queda); «Horario», «Hoy» y las caritas siguen abajo y se pueden tocar.
    test('el aviso que flota con la letra al 150 %: «Verlo» no tapa la hora y se apaga lo que tapa', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto || ancho !== 'compu', 'El aviso de un renglón es de computadora');
      await visit(page, '/');
      await ventana(page).getByRole('button', { name: 'Cerrar y decidir después' }).click();
      const aviso = flota(page);
      await expect(aviso).toContainText('Se liberó tu lugar');
      await aviso.dispatchEvent('pointerover');
      expect((await aviso.boundingBox())!.width, 'con la letra normal').toBe(400);
      // La letra grande se mide ya a 1024 (CI 49451474789: los dos cambios cayeron en el mismo cuadro): si el aviso decide si
      // tapa el mes solo con esa medida, a 1440 lo dejaba apagado aunque cupiera. Así se revisa siempre ese camino.
      await page.setViewportSize({ width: 1024, height: 900 });
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      await letraGrande(page);
      const campana = page.getByRole('button', { name: /^Tus avisos/ }).filter({ visible: true });
      // La etiqueta de la semana, lo que se apaga; «Horario» y las caritas.
      const renglon = page.locator('[data-titulo-horario]').filter({ visible: true });
      const bloque = renglon.locator('p[data-apaga-con-aviso~="flota"]');
      const horario = renglon.getByRole('heading', { name: 'Horario' });
      const caritas = renglon.locator('[data-caritas]');
      // Si va la tira larga lo dicen los datos (horario.json), no la pantalla, y la pantalla debe coincidir: así la rama no
      // cambia con la hora a la que se corre (regla 5).
      const conTira = conTiraLarga();
      await (conTira ? expect(renglon).toHaveAttribute('data-tira', '') : expect(renglon).not.toHaveAttribute('data-tira'));
      for (const w of [1024, 1280, 1440]) {
        await page.setViewportSize({ width: w, height: 900 });
        const medir = () =>
          aviso.evaluate((a) => {
            const boton = a.querySelector('a')!.getBoundingClientRect();
            const textos = [...a.querySelectorAll('b, span.text-sm')].flatMap((e) => {
              const r = document.createRange();
              r.selectNodeContents(e);
              return [...r.getClientRects()];
            });
            const caja = a.getBoundingClientRect();
            // El texto a la altura del botón no pasa de su orilla izquierda.
            const tapado = textos.filter((q) => q.bottom > boton.top && q.top < boton.bottom && q.right > boton.left - 0.5);
            const [titulo, hora] = [a.querySelector('b')!.getBoundingClientRect(), a.querySelector('span.text-sm')!.getBoundingClientRect()];
            const punto = getComputedStyle(a.querySelector('span.text-sm > [aria-hidden]')!).display !== 'none';
            return { tapado: tapado.length, ancho: caja.width, bajo: hora.top >= titulo.bottom - 1, punto };
          });
        // Que la hora baje de renglón (sin el «·») lo decide el aviso al medirse (`partido`, con un ResizeObserver): llega al
        // cuadro siguiente del cambio de letra, no en el mismo, y con la ventana ya en 1024 no hay otro cambio que le dé ese
        // cuadro. Se espera a que se acomode; si no baja, falla igual. «Verlo» no tapa el texto y el aviso sigue de 400.
        await expect
          .poll(medir, { message: `${w}: «Verlo» no tapa el texto, de 400, la hora abajo y sin el «·»` })
          .toEqual({ tapado: 0, ancho: 400, bajo: true, punto: false });
        const [a, c, t] = [(await aviso.boundingBox())!, (await campana.boundingBox())!, (await bloque.boundingBox())!];
        // Redondeado: en dos renglones el renglón cae en medio píxel. De 78 de alto: el título en rem crece con la letra al
        // 150 % (decidido por el usuario el 2026-12-13).
        expect([a.width, Math.round(a.height)], `${w}: 400 × 78`).toEqual([400, 78]);
        expect(c.width, `${w}: la campana de 66`).toBe(66);
        expect(Math.round(c.x - (a.x + a.width)), `${w}: 16 px antes de la campana`).toBe(16);
        // Dentro de su columna: de la orilla del título (la del relleno de la columna) a la campana.
        expect(a.x, `${w}: dentro de su columna`).toBeGreaterThanOrEqual(t.x);
        expect(Math.abs(a.y + a.height / 2 - (c.y + c.height / 2)), `${w}: al centro del renglón`).toBeLessThanOrEqual(0.5);
        const c2 = await caritas.evaluate((e) => e.getBoundingClientRect().toJSON() as DOMRect);
        const pisa = a.x < c2.x + c2.width && c2.x < a.x + a.width && a.y < c2.y + c2.height && c2.y < a.y + a.height;
        if (conTira) {
          await expect(renglon, `${w}: en dos renglones`).toHaveAttribute('data-dos-renglones', 'true');
          await expect(renglon.locator('[data-apaga-con-aviso~="vista-tira"]'), `${w}: la vista se apaga`).toHaveCSS('opacity', '0');
          await expect(bloque, `${w}: el mes ${w === 1440 ? 'se queda' : 'se apaga'}`).toHaveCSS('opacity', w === 1440 ? '1' : '0');
          if (w === 1440) expect(a.x - (t.x + t.width), `${w}: cabe junto al mes`).toBeGreaterThanOrEqual(8);
          expect(pisa, `${w}: las caritas van debajo del aviso`).toBe(false);
          await expect(caritas, `${w}: las caritas, a la vista`).toHaveCSS('opacity', '1');
          expect(await tomaElFoco(caritas.locator('button').first()), `${w}: a la vista, con el teclado`).toBe(true);
        } else if (w === 1440) {
          expect(a.x - (t.x + t.width), `${w}: cabe junto al título`).toBeGreaterThanOrEqual(8);
          await expect(bloque, `${w}: la semana no se apaga`).toHaveCSS('opacity', '1');
          expect(pisa, `${w}: el aviso pisa las caritas`).toBe(true);
          await expect(caritas, `${w}: las caritas se apagan`).toHaveCSS('opacity', '0');
          // Revisión de las tandas 4 y 5 de la 4c, punto 5: apagadas, el teclado tampoco las alcanza.
          await expect.poll(() => tomaElFoco(caritas.locator('button').first()), { message: `${w}: apagadas, fuera del teclado` }).toBe(false);
        } else {
          await expect(bloque, `${w}: la semana se apaga`).toHaveCSS('opacity', '0');
          expect(pisa, `${w}: las caritas van debajo del aviso`).toBe(false);
          await expect(caritas, `${w}: las caritas, a la vista`).toHaveCSS('opacity', '1');
          expect(await tomaElFoco(caritas.locator('button').first()), `${w}: a la vista, con el teclado`).toBe(true);
        }
        // Ni él ni el bloque del título que lo lleva.
        await expect(horario, `${w}: «Horario» se queda`).toHaveCSS('opacity', '1');
        await expect(horario.locator('..'), `${w}: «Horario» se queda`).toHaveCSS('opacity', '1');
        await expect(campana, `${w}: la campana, libre`).toHaveCSS('opacity', '1');
      }
      // Al irse (a los 8 s), la semana (o el mes y la vista, con la tira) y las caritas regresan.
      await page.setViewportSize({ width: 1024, height: 900 });
      await expect(bloque).toHaveCSS('opacity', '0');
      await page.setViewportSize({ width: 1440, height: 900 });
      if (!conTira) await expect(caritas).toHaveCSS('opacity', '0');
      await aviso.dispatchEvent('pointerout');
      await expect(aviso).toHaveCount(0, { timeout: 12_000 });
      await expect(caritas).toHaveCSS('opacity', '1');
      expect(await tomaElFoco(caritas.locator('button').first()), 'de regreso, con el teclado').toBe(true);
      if (conTira) await expect(renglon.locator('[data-apaga-con-aviso~="vista-tira"]'), 'la vista regresa').toHaveCSS('opacity', '1');
      await page.setViewportSize({ width: 1024, height: 900 });
      await expect(bloque).toHaveCSS('opacity', '1');
      // La opacidad en 150 ms; lo que deja de tocarse (`visibility`) cambia al terminar de apagarse.
      await expect(caritas).toHaveCSS('transition-duration', '0.15s, 0.15s');
      await expect(caritas).toHaveCSS('transition-property', 'opacity, visibility');
      // Con «reducir movimiento», sin la transición (la regla general la deja en 0.01 ms).
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect.poll(() => caritas.evaluate((e) => parseFloat(getComputedStyle(e).transitionDuration))).toBeLessThan(0.001);
    });

    test('Mis clases: el renglón sin clases', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, '/mis-clases');
      const boleto = page.getByRole('article', { name: /^Se liberó tu lugar/ }).filter({ visible: true });
      const renglon = boleto.locator('p').filter({ hasText: 'Ya no te quedan clases.' });
      await expect(renglon).toBeVisible();
      const tomarSin = boleto.getByRole('button', { name: /^Tomar mi lugar/ });
      await expect(tomarSin).toBeDisabled();
      // A5: apagado sin salir del orden de Tab, y nombra su porqué.
      await expect(tomarSin).toHaveAttribute('aria-disabled', 'true');
      await expect(tomarSin).not.toHaveAttribute('disabled');
      await expect(tomarSin).toHaveAccessibleDescription(/Ya no te quedan clases\./);
      // Con Enter no toma nada: ninguna acción sale al servidor y se queda en Mis clases con el foco en el botón.
      const acciones: string[] = [];
      const anotar = (r: import('@playwright/test').Request) => {
        if (r.method() === 'POST' && r.headers()['next-action'] !== undefined) acciones.push(r.url());
      };
      page.on('request', anotar);
      await tomarSin.focus();
      await page.keyboard.press('Enter');
      await page.waitForTimeout(800);
      page.off('request', anotar);
      expect(acciones).toEqual([]);
      await expect(page).toHaveURL(/\/mis-clases$/);
      await expect(tomarSin).toBeFocused();
      await expect(tomarSin).not.toHaveAttribute('aria-busy');
      if (!esComputadora(page)) {
        await expect(renglon.getByRole('link', { name: 'Ver paquetes' })).toHaveAttribute('href', '/paquetes?de=mis-clases');
        return;
      }
      await expect(boleto.getByRole('link', { name: 'Ver paquetes' })).toHaveCount(0);
      // La caja justa de un texto (no la de su renglón, que en una columna flex llega a todo lo ancho).
      const texto = (l: typeof boleto) => l.evaluate((el) => { const r = document.createRange(); r.selectNodeContents(el); const q = r.getBoundingClientRect(); return { x: q.x, y: q.y, width: q.width, height: q.height }; });
      const encima = (a: { x: number; y: number; width: number; height: number }, b: typeof a) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
      for (const width of [1024, 1100, 1200, 1215, 1280, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const r = (await renglon.boundingBox())!;
        const b = (await boleto.boundingBox())!;
        expect(r.x >= b.x && r.x + r.width <= b.x + b.width && r.y >= b.y && r.y + r.height <= b.y + b.height, `dentro del boleto a ${width}`).toBe(true);
        for (const [que, l] of [
          ['la coach', boleto.getByText(/^Con /)],
          ['el reloj', boleto.getByRole('timer')],
          ['la hora', boleto.locator('.font-heading.tabular-nums')],
        ] as const) {
          expect(encima(r, await texto(l)), `tapa ${que} a ${width}`).toBe(false);
        }
      }
    });
  });

  // G23 con una frase que parte en dos renglones, y G33 (elegido el 2026-12-06): en el boleto de computadora, mientras se
  // ve el aviso de fallo de «No lo quiero», el renglón sin clases no sale; vuelve cuando el aviso se quita. Irene: la acción
  // se corta antes de llegar (sin internet), así que no suelta nada. Solo computadora.
  test.describe(`Se liberó tu lugar, sin clases y dos renglones (${ancho})`, () => {
    test.use({ storageState: OFERTA_VENCE });

    test('Mis clases: con el aviso de fallo no sale el renglón sin clases; vuelve al quitarse el aviso', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto || ancho !== 'compu', 'Solo el boleto de computadora');
      await visit(page, '/mis-clases');
      const boleto = page.getByRole('article', { name: /^Se liberó tu lugar/ }).filter({ visible: true });
      const renglon = boleto.locator('p').filter({ hasText: 'Tu paquete vence antes de esta clase.' });
      const tomar = boleto.getByRole('button', { name: /^Tomar mi lugar/ });
      await expect(renglon).toBeVisible();
      await expect(boleto.getByRole('link', { name: 'Ver paquetes' })).toHaveCount(0);
      for (const width of [1024, 1100, 1200, 1215, 1280, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        expect((await renglon.boundingBox())!.height, `dos renglones a ${width}`).toBeGreaterThan(30);
      }
      // Sin el aviso, «Tomar mi lugar» nombra el renglón.
      const sinId = (await renglon.getAttribute('id'))!;
      const describedby = async () => ((await tomar.getAttribute('aria-describedby')) ?? '').split(/\s+/).filter(Boolean);
      expect(await describedby()).toContain(sinId);
      // La acción se queda esperando hasta que la prueba la corta: así se ve el boleto mientras sale y luego con el fallo.
      // `llega()` espera a que la acción llegue a la red y devuelve con qué cortarla.
      let avisa: (cortar: () => void) => void = () => {};
      const llega = () => new Promise<() => void>((r) => (avisa = r));
      await page.route('**/*', async (route) => {
        if (route.request().method() !== 'POST' || route.request().headers()['next-action'] === undefined) return route.fallback();
        await new Promise<void>((r) => avisa(() => r()));
        await route.abort('internetdisconnected');
      });
      const no = boleto.getByRole('button', { name: /^No lo quiero/ });
      const fallo = boleto.getByRole('alert');
      let llego = llega();
      await no.click();
      await expect(boleto.getByText('Saliendo…')).toBeVisible();
      (await llego)();
      await expect(fallo).toHaveText('No pudimos sacarte de la lista. Revisa tu internet e inténtalo otra vez.');
      await expect(renglon).toHaveCount(0);
      // «Tomar mi lugar» no apunta a un renglón que no está.
      for (const ref of await describedby()) expect(await page.locator(`[id="${ref}"]`).count(), `aria-describedby «${ref}»`).toBe(1);
      expect(await describedby()).not.toContain(sinId);
      const texto = (l: typeof boleto) => l.evaluate((el) => { const r = document.createRange(); r.selectNodeContents(el); const q = r.getBoundingClientRect(); return { x: q.x, y: q.y, width: q.width, height: q.height }; });
      const encima = (a: { x: number; y: number; width: number; height: number }, b: typeof a) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
      const dentro = (a: { x: number; y: number; width: number; height: number }, b: typeof a) => a.x >= b.x && a.x + a.width <= b.x + b.width && a.y >= b.y && a.y + a.height <= b.y + b.height;
      for (const width of [1024, 1100, 1200, 1215, 1280, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await expect(renglon).toHaveCount(0);
        const f = (await fallo.boundingBox())!;
        const b = (await boleto.boundingBox())!;
        expect(dentro(f, b), `el aviso dentro del boleto a ${width}`).toBe(true);
        // C2 (3e): el aviso va en su propio renglón, a lo ancho del boleto y alineado con la hora.
        const hora = (await boleto.locator('.font-heading.tabular-nums').boundingBox())!;
        expect(Math.abs(f.x - hora.x), `el aviso alineado con la hora a ${width}`).toBeLessThanOrEqual(1);
        expect(f.y, `el aviso debajo de los botones a ${width}`).toBeGreaterThanOrEqual((await tomar.boundingBox())!.y + 44);
        // Con el aviso, la columna de los botones puede ser la más alta: el boleto crece y los botones no tocan su orilla de
        // arriba ni el aviso la de abajo (14 px, como la columna de la hora).
        const t = (await tomar.boundingBox())!;
        expect(t.y - b.y, `aire arriba de los botones a ${width}`).toBeGreaterThanOrEqual(14 - 0.5);
        expect(b.y + b.height - (f.y + f.height), `aire abajo del aviso a ${width}`).toBeGreaterThanOrEqual(14 - 0.5);
        // A 1024 (boleto de menos de 580 px), unos 205 px como el caso «con fallo» del dibujo, no 245.
        if (width === 1024) expect(b.height, 'alto del boleto con fallo a 1024').toBeLessThan(215);
        for (const [que, l] of [
          ['la coach', boleto.getByText(/^Con /)],
          ['el reloj', boleto.getByRole('timer')],
          ['la hora', boleto.locator('.font-heading.tabular-nums')],
        ] as const) {
          expect(encima(f, await texto(l)), `el aviso tapa ${que} a ${width}`).toBe(false);
        }
      }
      // Al volver a intentarlo el aviso se quita y el renglón vuelve (mientras sale); al fallar otra vez, se va de nuevo.
      llego = llega();
      await no.click();
      await expect(fallo).toHaveCount(0);
      await expect(renglon).toBeVisible();
      expect(await describedby()).toContain(sinId);
      (await llego)();
      await expect(fallo).toBeVisible();
      await expect(renglon).toHaveCount(0);
    });

    // C2 (3e): en celular el error también va solo: con el aviso de fallo no sale «Ya no te quedan clases. Ver paquetes».
    test('Mis clases en celular: con el aviso de fallo no sale el renglón sin clases', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto || ancho !== 'cel', 'La tarjeta de celular');
      await visit(page, '/mis-clases');
      const tarjeta = page.getByRole('article', { name: /^Se liberó tu lugar/ }).filter({ visible: true });
      const renglon = tarjeta.locator('p').filter({ hasText: 'Tu paquete vence antes de esta clase.' });
      await expect(renglon).toBeVisible();
      await page.route('**/*', (route) => (route.request().method() === 'POST' && route.request().headers()['next-action'] !== undefined ? route.abort('internetdisconnected') : route.fallback()));
      const no = tarjeta.getByRole('button', { name: /^No lo quiero/ });
      await no.click();
      const fallo = tarjeta.getByRole('alert');
      await expect(fallo).toHaveText('No pudimos sacarte de la lista. Revisa tu internet e inténtalo otra vez.');
      await expect(renglon).toHaveCount(0);
      // A 16 px de los botones (`.gc-ce`).
      expect(Math.round((await fallo.boundingBox())!.y - ((await no.boundingBox())!.y + (await no.boundingBox())!.height))).toBe(16);
      await page.unrouteAll();
    });
  });

  // G24: «No lo quiero» de un lugar que ya tomó en otro aparato (aquí, otra pestaña). La acción vuelve a pintar la página
  // sin esa oferta; el aviso al abrir la app se queda con «Ya tomaste este lugar» hasta que lo cierre. En la página de la
  // clase no cambia: termina en «Ya tienes lugar en esta clase.» (decidido por el usuario, 2026-12-05). Cada prueba tiene
  // su Yara (`sesionYa`) con sus lugares: ninguna depende de otra. En un reintento ya tomó el lugar, así que van sin
  // reintento (como las de Sin clases y las de cambiar de paquete en Mis clases).
  test.describe(`Ya tomaste este lugar: el aviso (${ancho})`, () => {
    test.describe.configure({ retries: 0 });
    test.use({ storageState: sesionYa('aviso', ancho) });

    test('el aviso al abrir la app se queda con «Ya tomaste este lugar»; con la ✕ sale el siguiente', async ({ page, context }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, '/');
      await expect(ventana(page).getByText('Lista de espera · 1 de 2')).toBeVisible();
      await tomarEnOtraPestana(context, casos(ancho).avisoYa);
      await Promise.all([respuestaDeAccion(page), ventana(page).getByRole('button', { name: 'No lo quiero' }).click()]);
      // La acción terminó (el botón ya no dice «Saliendo de la lista…») con la página nueva, que ya no trae esta oferta: la
      // ventana sigue, con el renglón, sin que la siguiente la reemplace a media lectura.
      await expect(ventana(page).getByRole('status').filter({ hasText: YA_TOMADO })).toBeVisible();
      // D-60: aparece con su efecto (`gc-aparece`: 0.25 s, ease-out), sin el retraso del dibujo: la ventana ya está abierta.
      const efectos = await ventana(page)
        .getByRole('status')
        .filter({ hasText: YA_TOMADO })
        .evaluate((p) =>
          p.getAnimations().map((a) => {
            const t = a.effect!.getTiming();
            // La curva de una animación de CSS va en sus cuadros, no en `getTiming()` (que dice «linear»).
            return { nombre: (a as CSSAnimation).animationName, dura: t.duration, retraso: t.delay, curva: getComputedStyle(p).animationTimingFunction };
          }),
        );
      expect(efectos).toContainEqual({ nombre: 'a-ya-aparece', dura: 250, retraso: 0, curva: 'ease-out' });
      // D-56 (J2): sin reloj, sin «Tomar mi lugar» ni «No lo quiero»; un solo botón, «Ver en Mis clases», con el foco.
      await expect(ventana(page).getByRole('timer')).toHaveCount(0);
      await expect(ventana(page).getByText('para tomarlo')).toHaveCount(0);
      // Sin el plazo ni qué clase usa: la lista no se pinta (no solo se esconde).
      await expect(ventana(page).getByText(/^Te lo guardamos hasta/)).toHaveCount(0);
      await expect(ventana(page).getByRole('button', { name: /Tomar mi lugar|No lo quiero/ })).toHaveCount(0);
      const ver = ventana(page).getByRole('link', { name: 'Ver en Mis clases' });
      await expect(ver).toHaveAttribute('href', '/mis-clases');
      await expect(ver).toBeFocused();
      // D-60: en un renglón, al centro de la ventana y arriba del botón.
      const renglon = (await ventana(page).getByRole('status').filter({ hasText: YA_TOMADO }).boundingBox())!;
      const [boton, hoja] = [(await ver.boundingBox())!, (await ventana(page).boundingBox())!];
      expect(renglon.height).toBeLessThan(24);
      expect(renglon.y + renglon.height).toBeLessThan(boton.y);
      expect(Math.abs(renglon.x + renglon.width / 2 - (hoja.x + hoja.width / 2))).toBeLessThanOrEqual(1);
      // Su foto (`2e-oferta-ya-tomado`) la saca capturas-2e.alumna.ts, en la red.
      await expect(ventana(page).getByText('Lista de espera · 1 de 2')).toBeVisible();
      await expect(ventana(page).getByText(/^También se liberó tu lugar/)).toBeVisible();
      await revisarAccesibilidad(page, '[role="dialog"]');
      // D-31: con el lugar ya tomado no queda nada que decidir; la ✕ solo se llama «Cerrar».
      await expect(ventana(page).getByRole('button', { name: 'Cerrar y decidir después' })).toHaveCount(0);
      await ventana(page).getByRole('button', { name: 'Cerrar', exact: true }).click();
      await expect(ventana(page).getByText('Lista de espera', { exact: true })).toBeVisible();
      await expect(ventana(page).getByText(YA_TOMADO)).toHaveCount(0);
      // La siguiente es un aviso normal: su ✕ vuelve a ser «Cerrar y decidir después».
      await expect(ventana(page).getByRole('button', { name: 'Cerrar y decidir después' })).toBeVisible();
      await expect(ventana(page).getByRole('button', { name: 'Cerrar', exact: true })).toHaveCount(0);
    });
  });

  test.describe(`Ya tomaste este lugar: la página de la clase (${ancho})`, () => {
    test.describe.configure({ retries: 0 });
    test.use({ storageState: sesionYa('clase', ancho) });

    test('en la página de la clase no cambia: termina en «Ya tienes lugar en esta clase.»', async ({ page, context }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      const { claseYa } = casos(ancho);
      await visit(page, `/clase/${claseYa}`);
      await expect(ventana(page)).toBeVisible();
      await tomarEnOtraPestana(context, claseYa);
      await ventana(page).getByRole('button', { name: 'No lo quiero' }).click();
      const panel = esComputadora(page) ? page.getByRole('complementary', { name: 'Tu reserva' }) : page.getByRole('dialog');
      await expect(panel.getByText('Ya tienes lugar en esta clase.')).toBeVisible();
      await expect(ventana(page)).toHaveCount(0);
      await expect(page).toHaveURL(new RegExp(`/clase/${claseYa}$`));
    });
  });

  test.describe(`Ya tomaste este lugar: el reloj en cero (${ancho})`, () => {
    test.describe.configure({ retries: 0 });
    test.use({ storageState: sesionYa('reloj', ancho) });

    test('con «Ya tomaste», el reloj (que ya no se ve) en cero cierra la ventana sin «Se acabó el tiempo» y el foco no se pierde', async ({ page, context }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await page.clock.install({ time: new Date() });
      await visit(page, '/');
      await expect(ventana(page).getByText('Lista de espera', { exact: true })).toBeVisible();
      await tomarEnOtraPestana(context, casos(ancho).relojYa);
      // El saldo del menú (está en la página a los dos anchos; en celular, escondido) todavía no cuenta la clase que tomó en
      // la otra pestaña.
      const saldo = page.locator('aside[aria-label="Menú"] [data-saldo-texto]');
      const antes = (await saldo.textContent())!;
      await ventana(page).getByRole('button', { name: 'No lo quiero' }).click();
      const renglon = ventana(page).getByRole('status').filter({ hasText: YA_TOMADO });
      await expect(renglon).toBeVisible();
      await expect(ventana(page).getByRole('link', { name: 'Ver en Mis clases' })).toBeVisible();
      // La acción contesta antes de que llegue su página («Ya tomaste» sale primero). Esa página trae otro `ahora` del
      // servidor, y el reloj mide con él la diferencia con el del aparato. Si llegara a media vuelta del salto (Playwright
      // mueve la hora y deja correr la página entre timer y timer), la mediría con la hora ya adelantada y el salto se
      // perdería: el servidor no se adelanta. Antes de saltar se espera a que esté puesta: el saldo ya cuenta esa clase.
      await expect(saldo).not.toHaveText(antes);
      // La oferta dura 4 horas: el reloj del aparato pasa de su hora.
      await page.clock.fastForward('04:10:00');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByText('Se acabó el tiempo')).toHaveCount(0);
      // El foco va al título de la página, no se queda en la página entera.
      const titulo = page.locator('main h1, main h2').first();
      await expect(titulo).toBeFocused();
      await expect(titulo).toHaveAttribute('tabindex', '-1');
      await expect(page.getByText('Se acabó el tiempo')).toHaveCount(0);
    });
  });

  // Dos pestañas: con la ventana abierta en una, toma el lugar en la otra. Al cerrar la primera con la ✕, la página se vuelve
  // a pedir y el aviso que flota no afirma «Se liberó tu lugar» de un lugar que ya es suyo.
  test.describe(`Se liberó tu lugar: tomado en otra pestaña (${ancho})`, () => {
    test.describe.configure({ retries: 0 });
    test.use({ storageState: sesionYa('pestanas', ancho) });

    test('al cerrar con la ✕ la ventana de un lugar que ya tomó en otra pestaña, el aviso que flota no sale', async ({ page, context }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, '/');
      await expect(ventana(page).getByText('Lista de espera', { exact: true })).toBeVisible();
      await tomarEnOtraPestana(context, casos(ancho).pestanasYa);
      await ventana(page).getByRole('button', { name: 'Cerrar y decidir después' }).click();
      await expect(ventana(page)).toHaveCount(0);
      // El aviso saldría a los 0.4 s y se quedaría 8: pasado un segundo no está (o ya se quitó).
      await page.waitForTimeout(1_000);
      await expect(flota(page)).toHaveCount(0);
    });
  });

  test.describe(`Se liberó tu lugar: camino a la reserva hecha (${ancho})`, () => {
    test.describe.configure({ retries: 0 });
    test.use({ storageState: sesionYa('yendo', ancho) });

    test('«Tomar mi lugar»: mientras llega la reserva hecha, «1 de 2» y la línea de la siguiente se quedan', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, '/');
      const linea = ventana(page).getByText(/^También se liberó tu lugar/);
      await expect(ventana(page).getByText('Lista de espera · 1 de 2')).toBeVisible();
      await expect(linea).toBeVisible();
      // La reserva hecha no llega hasta que se suelte: la ventana sigue, cargando (C10). Es una guarda: con el código de
      // antes de 50557e2 también pasa (la página que trae la acción, ya sin esta oferta, no se pinta mientras va a
      // `/hecha`), pero si eso cambia, la cuenta y la línea no deben moverse.
      let soltar: () => void = () => undefined;
      const puerta = new Promise<void>((r) => (soltar = r));
      const hecha = (url: URL) => url.pathname.endsWith('/hecha');
      await page.route(hecha, async (route) => {
        await puerta;
        await route.fallback();
      });
      const pedida = page.waitForRequest((r) => hecha(new URL(r.url())));
      await Promise.all([respuestaDeAccion(page), ventana(page).getByRole('button', { name: 'Tomar mi lugar' }).click()]);
      await pedida;
      await expect(ventana(page).getByText('Tomando tu lugar…')).toBeVisible();
      await expect(ventana(page).getByText('Lista de espera · 1 de 2')).toBeVisible();
      await expect(linea).toBeVisible();
      soltar();
      await expect(page).toHaveURL(/\/hecha$/);
    });
  });

  // A6 con «No lo quiero» del boleto de Mis clases: la misma Yara de arriba, con el lugar que le queda (o el primero, si
  // esta prueba corre sola). Sin filas que esperan, el foco va al título de la página y sale «Listo: saliste de la lista.».
  test.describe(`Se liberó tu lugar: «No lo quiero» en Mis clases (${ancho})`, () => {
    test.describe.configure({ retries: 0 });
    test.use({ storageState: sesionYa('yendo', ancho) });

    test('«No lo quiero» en el boleto: «Saliendo…» en el mismo botón y, al salir, el foco al título de la página', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, '/mis-clases');
      const no = page.getByRole('button', { name: /^No lo quiero/ }).filter({ visible: true });
      const antes = await no.count();
      expect(antes).toBeGreaterThanOrEqual(1);
      let soltar: () => void = () => undefined;
      const puerta = new Promise<void>((r) => (soltar = r));
      await page.route('**/*', async (route) => {
        if (route.request().method() !== 'POST' || route.request().headers()['next-action'] === undefined) return route.fallback();
        await puerta;
        await route.fallback();
      });
      await no.first().focus();
      await page.keyboard.press('Enter');
      const saliendo = page.getByRole('button', { name: 'Saliendo…' }).filter({ visible: true });
      await expect(saliendo).toBeFocused();
      await expect(saliendo).toHaveAttribute('aria-busy', 'true');
      soltar();
      await expect(no).toHaveCount(antes - 1);
      await expect(page.getByRole('heading', { name: 'Lista de espera' })).toHaveCount(0);
      await expect(page.locator('#mis-clases-t')).toBeFocused();
      // Grupo 11 de la sexta página de la 4c (`i-nlq-*`): el boleto se va y sale el mismo aviso de «Salir de la lista»,
      // en su región viva; ya no hay otro anuncio aparte.
      const listo = page.locator('[data-aviso]');
      await expect(listo).toHaveText('Listo: saliste de la lista.');
      await expect(page.getByRole('status').filter({ has: listo })).toHaveCount(1);
      await expect(page.getByRole('status').filter({ hasText: /^Saliste de la lista\.$/ })).toHaveCount(0);
      await page.unroute('**/*');
    });
  });
}

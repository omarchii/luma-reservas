import { expect, test, type Locator, type Page } from '@playwright/test';
import { ALUMNA, auth2d, esComputadora, migasComoElDibujo, sesionAvisos, visit } from './alumna-helpers';

// D-32 (2026-12-06): las páginas principales llevan la campana; una página hija que es una vuelta hacia atrás lleva una
// ✕ en el lugar y del tamaño de la campana, que regresa a su madre y es la única salida (sin el círculo de «Regresar»).
// Congelar se queda con la campana. En celular se mide contra la campana de una página principal del mismo armazón. En
// computadora (H1, `e-x-*` de la 4c, aprobado el 2026-12-11): al final del renglón del título de su propia página, a 40 de
// la orilla derecha de su columna central; ya no se compara con la campana de Mis clases.

/** La campana que se ve (botón en computadora, liga en celular). */
const campana = (page: Page) => page.locator('[aria-label^="Tus avisos"]').filter({ visible: true });
/** Las ligas para regresar que se ven: en una hija, solo la ✕. */
const regresar = (page: Page) => page.locator('a[aria-label^="Regresar a"]').filter({ visible: true });

async function caja(l: Locator) {
  await expect(l).toBeVisible();
  const b = await l.boundingBox();
  if (!b) throw new Error('sin caja');
  return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), r: Math.round(b.x + b.width) };
}

/** La campana de una página principal: en celular, su caja entera; en computadora, el tamaño y la orilla derecha. */
async function cajaDeCampana(page: Page, ruta: string) {
  await visit(page, ruta);
  await expect(campana(page)).toHaveCount(1);
  return caja(campana(page));
}

/** Una hija: sin campana, una sola liga para regresar (la ✕), a su madre, y en el lugar de la campana. */
async function hija(page: Page, ruta: string, madre: { href: string; nombre: string }, comoLaCampana: { x: number; y: number; w: number; h: number; r: number } | null) {
  await visit(page, ruta);
  // Tu salud pasa por su esqueleto (`loading.tsx`, con la misma cabeza) antes de la página.
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(campana(page)).toHaveCount(0);
  await expect(regresar(page)).toHaveCount(1);
  const x = page.getByRole('link', { name: `Regresar a ${madre.nombre}` });
  await expect(x).toHaveAttribute('href', madre.href);
  const b = await caja(x);
  expect({ w: b.w, h: b.h }).toEqual({ w: 44, h: 44 });
  // Celular: en la cabecera, justo donde va la campana. Computadora: al final del renglón del título, a 40 de la orilla
  // derecha de su columna central (H1).
  if (esComputadora(page)) expect(b.r).toBe(await orillaDeLaColumna(x));
  else expect(b).toEqual(comoLaCampana!);
  return x;
}

/** Computadora: la orilla derecha de lo de adentro de la columna central (su borde menos los 40 de aire, `lg:px-10`). */
async function orillaDeLaColumna(l: Locator) {
  return l.evaluate((el) => {
    let c: HTMLElement | null = el.parentElement;
    while (c && getComputedStyle(c).paddingRight !== '40px') c = c.parentElement;
    if (!c) throw new Error('sin columna de 40 de aire');
    return Math.round(c.getBoundingClientRect().right - 40);
  });
}

test.describe('las hijas de Tu cuenta', () => {
  test.use({ storageState: ALUMNA });

  test('Mis datos, Tu salud, Términos y privacidad, Escríbenos y Qué te avisamos: la ✕ en el lugar de la campana', async ({ page }) => {
    const pc = esComputadora(page);
    // Celular: Cuenta, sin columna derecha; Mis clases, con ella (como Escríbenos y Términos). Computadora: no se compara (H1).
    const sinColumna = pc ? null : await cajaDeCampana(page, '/cuenta');
    const conColumna = pc ? null : await cajaDeCampana(page, '/mis-clases');
    const cuenta = { href: '/cuenta', nombre: 'Cuenta' };

    // Escríbenos: con la columna del estudio. Regresa a Tu cuenta. En computadora, la ✕ abajo con el título (`e-x-esc-*`).
    const xe = await hija(page, '/cuenta/escribenos', cuenta, conColumna);
    if (pc) {
      const titulo = await caja(page.getByRole('heading', { level: 1, name: '¿En qué te ayudamos?' }));
      const b = await caja(xe);
      expect(b.y + b.h).toBe(titulo.y + titulo.h);
    }
    await xe.click();
    await expect(page).toHaveURL(/\/cuenta$/);

    if (pc) {
      // Mis datos va en su columna de 560 al centro: la ✕ al final de su renglón del título, a la orilla de la columna.
      await visit(page, '/cuenta/datos');
      await expect(campana(page)).toHaveCount(0);
      await expect(regresar(page)).toHaveCount(1);
      const x = await caja(page.getByRole('link', { name: 'Regresar a Cuenta' }));
      const columna = await caja(page.locator('[data-mis-datos]'));
      const titulo = await caja(page.getByRole('heading', { level: 1, name: 'Mis datos' }));
      expect({ w: x.w, h: x.h, r: x.r, abajo: x.y + x.h }).toEqual({ w: 44, h: 44, r: columna.r, abajo: titulo.y + titulo.h });
      // Las migas se quedan.
      await expect(page.getByRole('main').getByRole('link', { name: 'Cuenta', exact: true })).toHaveAttribute('href', '/cuenta');
      // Términos: la ✕ al final del renglón de las migas, en la orilla de los 620 px del texto (la de sus pestañas).
      await visit(page, '/cuenta/politicas');
      await expect(campana(page)).toHaveCount(0);
      await expect(regresar(page)).toHaveCount(1);
      const xp = await caja(page.getByRole('link', { name: 'Regresar a Cuenta' }));
      const pestanas = await caja(page.getByRole('navigation', { name: 'Términos y privacidad' }));
      expect({ w: xp.w, h: xp.h, r: xp.r }).toEqual({ w: 44, h: 44, r: pestanas.r });
      // Qué te avisamos: en computadora es la página de Tus avisos (la de la campana), que se queda con ella.
      await visit(page, '/cuenta/avisos');
      await expect(campana(page)).toHaveCount(1);
      await expect(regresar(page)).toHaveCount(0);
    } else {
      await (await hija(page, '/cuenta/datos', cuenta, sinColumna)).click();
      await expect(page).toHaveURL(/\/cuenta$/);
      await (await hija(page, '/cuenta/politicas', cuenta, sinColumna)).click();
      await expect(page).toHaveURL(/\/cuenta$/);
      await (await hija(page, '/cuenta/avisos', cuenta, sinColumna)).click();
      await expect(page).toHaveURL(/\/cuenta$/);
      // Tu salud es su página en celular, hija de Mis datos.
      await (await hija(page, '/cuenta/salud', { href: '/cuenta/datos', nombre: 'Mis datos' }, sinColumna)).click();
      await expect(page).toHaveURL(/\/cuenta\/datos$/);
      // La etiqueta y el título no se movieron: la etiqueta a 84, como con el círculo de «Regresar».
      await visit(page, '/cuenta/escribenos');
      const etiqueta = page.getByRole('heading', { level: 1 }).locator('xpath=preceding-sibling::p[1]');
      // Con `useInnerText`, sin la miga escondida de computadora (y en mayúsculas, como se ve).
      await expect(etiqueta).toHaveText(/^Escríbenos$/i, { useInnerText: true });
      expect((await caja(etiqueta)).y).toBe(84);
    }
  });

  test('computadora: «Cuenta · …» como el dibujo, con el «·» y la etiqueta en la línea de la liga', async ({ page }) => {
    test.skip(!esComputadora(page), 'Las migas son de computadora');
    for (const ancho of [1280, 1440]) {
      await page.setViewportSize({ width: ancho, height: 900 });
      for (const ruta of ['/cuenta/escribenos', '/cuenta/datos', '/cuenta/politicas', '/cuenta/avisos']) {
        await visit(page, ruta);
        await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
        await test.step(`${ruta} a ${ancho}`, () => migasComoElDibujo(page, 'Cuenta'));
      }
    }
  });
});

test.describe('las hijas de Mis clases', () => {
  test.use({ storageState: auth2d('camino') });

  test('Tu camino y Todas mis clases: la ✕ en el lugar de la campana; Congelar se queda con la campana', async ({ page }) => {
    const pc = esComputadora(page);
    const sinColumna = pc ? null : await cajaDeCampana(page, '/cuenta');

    // Tu camino (con «Lo tuyo» a la derecha en computadora) regresa a Mis clases. En computadora, la ✕ junto a «Ver todas
    // mis clases», abajo con ella y 16 px a su derecha (`e-x-cam-*`); arriba ya no hay campana.
    const xc = await hija(page, '/mis-clases/camino', { href: '/mis-clases', nombre: 'Mis clases' }, sinColumna);
    if (pc) {
      const ver = await caja(page.getByRole('link', { name: 'Ver todas mis clases' }).filter({ visible: true }));
      const b = await caja(xc);
      expect({ abajo: b.y + b.h, aire: b.x - ver.r }).toEqual({ abajo: ver.y + ver.h, aire: 16 });
    }
    // Todas mis clases (sin columna) regresa a Tu camino, como su liga de arriba.
    const x = await hija(page, '/mis-clases/camino/lista', { href: '/mis-clases/camino', nombre: 'Tu camino' }, sinColumna);
    if (pc) {
      const titulo = await caja(page.getByRole('heading', { level: 1 }));
      const b = await caja(x);
      expect(b.y + b.h).toBe(titulo.y + titulo.h);
    }
    // En celular la ✕ es la única salida: la liga «Tu camino» de las migas es solo de computadora.
    await expect(page.getByRole('main').getByRole('link', { name: 'Tu camino', exact: true })).toBeVisible({ visible: pc });
    await x.click();
    await expect(page).toHaveURL(/\/mis-clases\/camino$/);
    await otroToque(page);
    await page.getByRole('link', { name: 'Regresar a Mis clases' }).click();
    await expect(page).toHaveURL(/\/mis-clases$/);

    // Congelar: una tarea con su formulario, no una vuelta: la campana se queda (y en celular, su círculo para regresar).
    await visit(page, '/congelar');
    await expect(campana(page)).toHaveCount(1);
    if (!pc) await expect(page.getByRole('link', { name: 'Regresar a Mis clases' })).toBeVisible();
  });

  test('computadora: «Mis clases · Tu camino» y «Tu camino · Todas mis clases» como el dibujo (`e-x-cam-*`)', async ({ page }) => {
    test.skip(!esComputadora(page), 'Las migas son de computadora');
    for (const ancho of [1280, 1440]) {
      await page.setViewportSize({ width: ancho, height: 900 });
      for (const [ruta, liga] of [['/mis-clases/camino', 'Mis clases'], ['/mis-clases/camino/lista', 'Tu camino']]) {
        await visit(page, ruta);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await test.step(`${ruta} a ${ancho}`, () => migasComoElDibujo(page, liga));
      }
    }
  });
});

// J1 y D-56 (2026-12-08): la ✕ regresa a la pantalla de la app de donde venía, y su nombre lo dice (A14). Sin pantalla
// anterior (entró por la dirección, por liga o correo, o recargó), a la madre, reemplazando la hija.

/** La ruta, lista para ir dentro de una expresión regular: cada signo especial con su barra invertida delante (`\\$&`). */
const escapa = (ruta: string) => ruta.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
/** Cambia de pantalla dentro de la app, como una liga, sin esperar su dirección (para la que la app reemplaza enseguida). */
const empujar = (page: Page, ruta: string) =>
  page.evaluate((r) => (window as unknown as { next: { router: { push: (r: string) => void } } }).next.router.push(r), ruta);
/** Lo mismo, y espera su dirección (para las que no tienen liga fija en la pantalla de origen). */
const ir = async (page: Page, ruta: string) => {
  await empujar(page, ruta);
  await expect(page).toHaveURL(new RegExp(`${escapa(ruta)}$`));
};
/** Tras la ✕, la app no hace caso a otro toque ahí mismo por 400 ms: las pruebas que tocan dos ✕ a propósito esperan más. */
const otroToque = (page: Page) => page.waitForTimeout(500);
/** La ✕ que se ve, por su nombre; la toca y espera la pantalla. */
async function cerrar(page: Page, nombre: string, url: RegExp) {
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  const x = page.getByRole('link', { name: nombre, exact: true }).filter({ visible: true });
  await expect(x).toHaveCount(1);
  await x.click();
  await expect(page).toHaveURL(url);
  await expect(page.getByRole('heading', { level: 1 }).filter({ visible: true }).first()).toBeVisible();
  await otroToque(page);
}

test.describe('la ✕ regresa de donde venía (J1)', () => {
  test.use({ storageState: ALUMNA });

  test('Escríbenos desde el horario regresa al horario; Tu salud desde Escríbenos, a Escríbenos', async ({ page }) => {
    await visit(page, '/');
    await ir(page, '/cuenta/escribenos');
    await cerrar(page, 'Regresar a Reservar', /\/$/);
    // Y de ahí, la pila sigue bien: Cuenta → Escríbenos → Tu salud → ✕ → Escríbenos → ✕ → Cuenta.
    await ir(page, '/cuenta');
    await ir(page, '/cuenta/escribenos');
    if (!esComputadora(page)) {
      await ir(page, '/cuenta/salud');
      await cerrar(page, 'Regresar a Escríbenos', /\/cuenta\/escribenos$/);
      await cerrar(page, 'Regresar a Cuenta', /\/cuenta$/);
    } else {
      // Computadora: Tu salud es la ventana de Mis datos (la dirección pasa a /cuenta/datos con un reemplazo, sin quedar
      // detrás). Cerrada la ventana, la ✕ de Mis datos regresa a Escríbenos, la pantalla de antes de Tu salud. La dirección
      // de en medio no se exige: si el reemplazo va rápido, ya no está cuando se mira.
      await empujar(page, '/cuenta/salud');
      await expect(page).toHaveURL(/\/cuenta\/datos$/);
      const ventana = page.getByRole('dialog', { name: 'Tu salud' });
      await expect(ventana).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(ventana).toHaveCount(0);
      await cerrar(page, 'Regresar a Escríbenos', /\/cuenta\/escribenos$/);
      await cerrar(page, 'Regresar a Cuenta', /\/cuenta$/);
    }
  });

  test('la ✕ es el atrás del navegador, y atrás y adelante no pierden de dónde venía', async ({ page }) => {
    await visit(page, '/');
    await ir(page, '/cuenta/escribenos');
    // Atrás y luego adelante hasta la hija: la ✕ sigue regresando al horario.
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await page.goForward();
    await expect(page).toHaveURL(/\/cuenta\/escribenos$/);
    await cerrar(page, 'Regresar a Reservar', /\/$/);
    // La ✕ regresó con el atrás del navegador: adelante vuelve a Escríbenos, que sigue regresando al horario.
    await page.goForward();
    await expect(page).toHaveURL(/\/cuenta\/escribenos$/);
    await cerrar(page, 'Regresar a Reservar', /\/$/);
  });

  test('dos toques seguidos en la ✕ regresan una sola pantalla y no sacan de la app', async ({ page }) => {
    const dobleToque = async () => {
      await expect(page).toHaveURL(/\/cuenta\/escribenos$/);
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
      await page.getByRole('link', { name: 'Regresar a Cuenta', exact: true }).filter({ visible: true }).dblclick();
      await expect(page).toHaveURL(/\/cuenta$/);
      // Que no siga de largo: un rato después sigue en Cuenta.
      await page.waitForTimeout(800);
      await expect(page).toHaveURL(/\/cuenta$/);
    };
    // Reservar → Cuenta → Escríbenos: queda en Cuenta, no en Reservar.
    await visit(page, '/');
    await ir(page, '/cuenta');
    await ir(page, '/cuenta/escribenos');
    await dobleToque();
    // Entró directo a Cuenta: Escríbenos es la segunda pantalla, y dos toques no la sacan de la app.
    await visit(page, '/cuenta');
    await page.getByRole('link', { name: /^Escríbenos Te contestamos por WhatsApp/ }).filter({ visible: true }).click();
    await dobleToque();
  });

  test('celular: otro toque enseguida, con Cuenta ya puesta, no abre la campana; uno después, sí', async ({ page }) => {
    test.skip(esComputadora(page), 'En computadora la campana abre su panel sin cambiar de pantalla');
    // La hora del segundo toque se le pone al evento: así no depende de lo que tarde en pintarse Cuenta.
    const tocaLaCampana = (msDespues: number) =>
      page.evaluate((ms) => {
        const campana = document.querySelector<HTMLElement>('a[href="/avisos"][aria-label^="Tus avisos"]')!;
        const r = campana.getBoundingClientRect();
        const toque = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 });
        const { __toque } = window as unknown as { __toque: number };
        Object.defineProperty(toque, 'timeStamp', { value: __toque + ms });
        campana.dispatchEvent(toque);
      }, msDespues);
    await visit(page, '/');
    await ir(page, '/cuenta');
    await ir(page, '/cuenta/escribenos');
    await page.evaluate(() => {
      window.addEventListener('click', (e) => ((window as unknown as { __toque: number }).__toque = e.timeStamp), { capture: true, once: true });
    });
    await cerrar(page, 'Regresar a Cuenta', /\/cuenta$/);
    await tocaLaCampana(200);
    await page.waitForTimeout(800);
    await expect(page).toHaveURL(/\/cuenta$/);
    await tocaLaCampana(600);
    await expect(page).toHaveURL(/\/avisos$/);
  });

  test('Términos y privacidad: cambiar de pestaña no se apila, la ✕ sale de un toque', async ({ page }) => {
    await visit(page, '/cuenta');
    await page.getByRole('main').getByRole('link', { name: /^Términos y privacidad/ }).filter({ visible: true }).first().click();
    await expect(page).toHaveURL(/\/cuenta\/politicas$/);
    const pestanas = page.getByRole('navigation', { name: 'Términos y privacidad' });
    await pestanas.getByRole('link', { name: 'Privacidad' }).click();
    await expect(page).toHaveURL(/\/cuenta\/politicas\?ver=privacidad$/);
    await pestanas.getByRole('link', { name: 'Términos' }).click();
    await expect(page).toHaveURL(/\/cuenta\/politicas$/);
    await pestanas.getByRole('link', { name: 'Privacidad' }).click();
    await expect(page).toHaveURL(/\/cuenta\/politicas\?ver=privacidad$/);
    await cerrar(page, 'Regresar a Cuenta', /\/cuenta$/);
  });

  test('Qué te avisamos desde Cuenta regresa a Cuenta; entrando por su dirección, también (la madre)', async ({ page }) => {
    // En computadora, Qué te avisamos es la misma página que Tus avisos (I2), sin ✕: ahí, Mis datos.
    await visit(page, '/cuenta');
    await page.getByRole('main').getByRole('link', { name: esComputadora(page) ? /^Mis datos/ : /^Avisos/ }).first().click();
    await expect(page).toHaveURL(esComputadora(page) ? /\/cuenta\/datos$/ : /\/cuenta\/avisos$/);
    await cerrar(page, 'Regresar a Cuenta', /\/cuenta$/);
    // Directo por la dirección: a la madre, y la madre no regresa a la hija (la ✕ la reemplazó).
    await visit(page, '/mis-clases/camino/lista');
    await cerrar(page, 'Regresar a Tu camino', /\/mis-clases\/camino$/);
    await expect(page.getByRole('link', { name: 'Regresar a Mis clases', exact: true }).filter({ visible: true })).toHaveAttribute('href', '/mis-clases');
  });
});

test.describe('la ✕ de Tu camino y Todas mis clases regresa de donde venía (J1)', () => {
  test.use({ storageState: auth2d('camino') });

  test('Tu camino desde Mis clases y Todas mis clases desde Tu camino; ida y vuelta', async ({ page }) => {
    await visit(page, '/mis-clases');
    await page.getByRole('link', { name: /Tu camino/ }).filter({ visible: true }).first().click();
    await expect(page).toHaveURL(/\/mis-clases\/camino$/);
    await page.getByRole('link', { name: 'Ver todas mis clases' }).filter({ visible: true }).first().click();
    await expect(page).toHaveURL(/\/mis-clases\/camino\/lista$/);
    await cerrar(page, 'Regresar a Tu camino', /\/mis-clases\/camino$/);
    await cerrar(page, 'Regresar a Mis clases', /\/mis-clases$/);
    // Tu camino abierto desde Todas mis clases (su liga de computadora, o desde la dirección y luego la liga): regresa ahí.
    await ir(page, '/mis-clases/camino/lista');
    await ir(page, '/mis-clases/camino');
    await cerrar(page, 'Regresar a Todas mis clases', /\/mis-clases\/camino\/lista$/);
  });
});

// Solo celular: en computadora Tus avisos y Qué te avisamos son la misma página (I2) y no llevan ✕.
for (const [ancho, proyecto] of [['cel', 'alumna-telefono']] as const) {
  test.describe(`Qué te avisamos desde Tus avisos (J1, ${ancho})`, () => {
    // Sin avisos: abrir su bandeja no gasta nada de otras pruebas.
    test.use({ storageState: sesionAvisos('elegir', ancho) });
    test.beforeEach(({}, info) => test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho'));

    test('regresa a Tus avisos, y Tus avisos a Cuenta; Tus avisos directo regresa a Cuenta (D10)', async ({ page }) => {
      await visit(page, '/cuenta');
      await page.getByRole('link', { name: /^Tus avisos/ }).click();
      await expect(page).toHaveURL(/\/avisos$/);
      await page.getByRole('link', { name: 'Elegir qué me avisan' }).click();
      await expect(page).toHaveURL(/\/cuenta\/avisos$/);
      await cerrar(page, 'Regresar a Tus avisos', /\/avisos$/);
      await page.getByRole('button', { name: 'Cerrar tus avisos' }).click();
      await expect(page).toHaveURL(/\/cuenta$/);
      // Directo: sin pantalla anterior, a Cuenta.
      await visit(page, '/avisos');
      await page.getByRole('button', { name: 'Cerrar tus avisos' }).click();
      await expect(page).toHaveURL(/\/cuenta$/);
    });
  });
}

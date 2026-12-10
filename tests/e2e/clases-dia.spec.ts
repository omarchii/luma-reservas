import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { COACH_CLASES, DUENA, RECEPCION, datosClases, enClases, revisarAccesibilidad, visit } from './helpers';

// El día de Clases (plan de Hoy y Clases, B3), con los datos de B2 (`datosClases`).
const EQUIS = 'Cerrar y regresar a la pantalla anterior';
const dia = (page: Page) => page.locator('[data-vista="dia"]');
/** Las clases del día (los siete días de arriba también son enlaces). */
const tarjetas = (page: Page) => dia(page).locator('a[href*="clase="]');
const tarjeta = (page: Page, c: { id: string }) => dia(page).locator(`a[href$="clase=${c.id}"]`);
const boton = (page: Page, name: string) => dia(page).getByRole('button', { name, exact: true });
/** Cerrar la clase como se cierra en cada tamaño: la ✕ en celular, el primer paso de «dónde estás» en computadora. */
const cerrarClase = (page: Page, info: TestInfo) =>
  info.project.name === 'telefono'
    ? page.getByRole('button', { name: EQUIS }).click()
    : page.getByRole('navigation', { name: 'Dónde estás' }).getByRole('link', { name: 'Clases', exact: true }).click();

/** Nada se sale de su tarjeta ni del día, ninguna palabra queda cortada y, dentro de una tarjeta, nada se encima. */
async function nadaCortado(page: Page) {
  const fallas = await dia(page).evaluate((raiz) => {
    const malas: string[] = [];
    const seVe = (el: Element) => el.getBoundingClientRect().width > 1 && el.getBoundingClientRect().height > 1;
    const dentro = (a: DOMRect, b: DOMRect) => a.left >= b.left - 0.6 && a.right <= b.right + 0.6;
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth) malas.push('la página se desliza a lo ancho');
    const todo = raiz.getBoundingClientRect();
    for (const caja of [...raiz.querySelectorAll('a, button, p, h1, h2')].filter(seVe)) {
      const quien = caja.getAttribute('aria-label') ?? caja.textContent?.slice(0, 30);
      const limite = caja.getBoundingClientRect();
      if (!dentro(limite, todo)) malas.push(`«${quien}» se sale del día`);
      // Lo que trae letra propia, foto o figura.
      const piezas = [...caja.querySelectorAll('*')].filter((el) => seVe(el) && (el.matches('img, [role="img"]') || [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue?.trim())));
      for (const el of piezas) {
        const r = el.getBoundingClientRect();
        const nombre = el.textContent?.trim().slice(0, 24) || el.tagName;
        if (!dentro(r, limite) || r.top < limite.top - 0.6 || r.bottom > limite.bottom + 0.6) malas.push(`«${quien}»: se sale «${nombre}»`);
        if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible') malas.push(`«${quien}»: cortado «${nombre}»`);
      }
      for (const [i, a] of piezas.entries())
        for (const b of piezas.slice(i + 1)) {
          if (a.contains(b) || b.contains(a)) continue;
          const [x, y] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
          if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 0.6 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 0.6)
            malas.push(`«${quien}»: se enciman «${a.textContent?.trim().slice(0, 24)}» y «${b.textContent?.trim().slice(0, 24)}»`);
        }
    }
    return malas;
  });
  expect(fallas).toEqual([]);
}

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });

  test('hoy: el título, los días, la tarjeta de la lista y abrirla', async ({ page }, info) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.hoy }));
    await expect(tarjeta(page, d.lista)).toContainText('4 de 5');
    await expect(tarjeta(page, d.lista)).toHaveAccessibleName(new RegExp(`^${d.lista.etiqueta}, con \\S.*, 4 de 5$`));
    if (info.project.name === 'computadora') {
      await expect(dia(page).getByRole('heading', { level: 1 })).toContainText(/^Hoy, /);
      await expect(page.getByRole('navigation', { name: 'Días de esta semana' }).locator('[aria-current="date"]')).toContainText('HOY');
    }
    await revisarAccesibilidad(page);
    await tarjeta(page, d.lista).click();
    await expect(page).toHaveURL(new RegExp(`clase=${d.lista.id}`));
    await expect(page.locator('[data-vista="clase"]')).toHaveAttribute('data-clase', d.lista.id);
    if (info.project.name === 'computadora') await expect(tarjeta(page, d.lista)).toHaveAttribute('aria-current', 'true');
    await revisarAccesibilidad(page);
  });

  test('hoy: «La que sigue» sale una vez y no se repite abajo', async ({ page }) => {
    await visit(page, enClases({ dia: datosClases().hoy }));
    const sigue = dia(page).getByRole('link', { name: /^La que sigue: / });
    // Depende de la hora a la que corre: si hoy ya no queda clase por empezar, no sale (lo prueba lo puro; con
    // `pnpm test:e2e:hora` se corre también a una hora de la mañana).
    if ((await sigue.count()) === 0) return;
    await expect(sigue).toHaveCount(1);
    const href = await sigue.getAttribute('href');
    await expect(dia(page).locator(`a[href="${href}"]`)).toHaveCount(1);
    // Y ya viene en el HTML del servidor: no brinca a su lugar después de cargar.
    expect(await (await page.request.get(enClases({ dia: datosClases().hoy }))).text()).toContain('aria-label="La que sigue: ');
  });

  test('al terminar una clase la pantalla se vuelve a leer: con una hoja abierta espera, y no lo hace a cada rato', async ({ page }) => {
    // El reloj de la página, en un día que ya ven: el del servidor no se mueve, así que cada lectura le contesta «aún no»,
    // que es el peor caso (dos lecturas y ya).
    const d = datosClases();
    await page.clock.install({ time: new Date(`${d.visto.dia}T00:30:00-05:00`) });
    let lecturas = 0;
    page.on('request', (r) => {
      const h = r.headers();
      if (h.rsc && !h['next-router-prefetch'] && new URL(r.url()).pathname === '/panel/clases') lecturas += 1;
    });
    await visit(page, enClases({ dia: d.visto.dia }));
    await page.waitForLoadState('networkidle');
    lecturas = 0;
    // Todavía no hay hojas de verdad (B4, B7 a B12): una marca como la suya.
    await page.evaluate(() => {
      const hoja = document.createElement('div');
      hoja.id = 'hoja-de-prueba';
      hoja.setAttribute('role', 'dialog');
      document.body.append(hoja);
    });
    await page.clock.fastForward('23:15:00'); // 11:45 PM: todas las de ese día ya terminaron
    await page.waitForLoadState('networkidle');
    expect(lecturas).toBe(0);
    await page.evaluate(() => document.getElementById('hoja-de-prueba')?.remove());
    await page.clock.fastForward('01:05');
    await expect.poll(() => lecturas).toBe(1);
    await page.clock.fastForward('01:05');
    await expect.poll(() => lecturas).toBe(2);
    for (let i = 0; i < 3; i++) await page.clock.fastForward('01:05');
    await page.waitForLoadState('networkidle');
    expect(lecturas).toBe(2);
  });

  // Decisión (a) del usuario: el día se queda montado con y sin clase abierta.
  for (const modo of ['con el dedo o el ratón', 'con el teclado'] as const)
    test(`abrir una clase desde su tarjeta, ${modo}, y cerrarla: el foco está en esa tarjeta`, async ({ page }, info) => {
      const d = datosClases();
      await visit(page, enClases({ dia: d.lista.dia }));
      const suya = tarjeta(page, d.lista);
      await suya.evaluate((el) => el.setAttribute('data-marca-de-prueba', 'la misma'));
      if (modo === 'con el teclado') {
        await suya.focus();
        await page.keyboard.press('Enter');
      } else await suya.click();
      await expect(page.locator('[data-vista="clase"]')).toHaveAttribute('data-clase', d.lista.id);
      await cerrarClase(page, info);
      await expect(page.locator('[data-vista="clase"]')).toHaveCount(0);
      await expect(suya).toBeVisible();
      await expect(suya).toBeFocused();
      await expect(suya).toHaveAttribute('data-marca-de-prueba', 'la misma');
    });

  test('la ✕ deja el día, y Atrás después no vuelve a abrir la clase; Atrás con la clase abierta también deja el día (contrato de A5)', async ({ page }, info) => {
    const d = datosClases();
    await visit(page, '/panel');
    await visit(page, enClases({ dia: d.hoy }));
    await tarjeta(page, d.lista).click();
    await expect(page).toHaveURL(new RegExp(`clase=${d.lista.id}`));
    await cerrarClase(page, info);
    await expect(page).not.toHaveURL(/clase=/);
    await expect(dia(page)).toHaveAttribute('data-dia', d.hoy);
    // `abrirClase` empujó una entrada y la ✕ la quitó con `router.back()`: Atrás sale de Clases, no reabre la clase.
    await page.goBack();
    await expect(page).toHaveURL(/\/panel$/);
    await visit(page, enClases({ dia: d.hoy }));
    await tarjeta(page, d.lista).click();
    await expect(page).toHaveURL(new RegExp(`clase=${d.lista.id}`));
    await page.goBack();
    await expect(page).not.toHaveURL(/clase=/);
    await expect(dia(page)).toHaveAttribute('data-dia', d.hoy);
    await expect(tarjeta(page, d.lista)).toBeVisible();
  });

  test('computadora: «Día | Semana», y tocar otro día de la semana lo abre', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'En celular los días son de la tarea B4.');
    const d = datosClases();
    await visit(page, enClases({ dia: d.hoy }));
    const dias = page.getByRole('navigation', { name: 'Días de esta semana' }).getByRole('link');
    await expect(dias).toHaveCount(7);
    const otro = dias.nth(d.hoy === d.lunes ? 1 : 0);
    await otro.click();
    await expect(dia(page)).not.toHaveAttribute('data-dia', d.hoy);
    await expect(otro).toHaveAttribute('aria-current', 'date');
    await expect(otro).toBeFocused();
    await expect(dia(page).getByRole('heading', { level: 1 })).not.toContainText('Hoy');
    await dia(page).getByRole('radiogroup', { name: 'Ver por' }).getByRole('radio', { name: 'Semana' }).click();
    await expect(page).toHaveURL(new RegExp(`vista=semana&semana=${d.lunes}`));
    await expect(dia(page)).toBeHidden();
  });

  test('un día pasado: cuántas llegaron y «Este día ya pasó.», sin agregar ni cerrar', async ({ page }, info) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.pasado.dia }));
    await expect(tarjeta(page, d.pasado.ocho)).toContainText('Llegaron 3');
    await expect(tarjeta(page, d.pasado.nueve)).toContainText('Llegó 1');
    await expect(dia(page).getByText('Este día ya pasó.')).toBeVisible();
    for (const b of ['Agregar una clase', 'Cerrar este día']) await expect(boton(page, b)).toHaveCount(0);
    // «Mañana» y «Tarde» son de celular; en computadora va una sola rejilla (duda 24).
    const titulo = dia(page).getByRole('heading', { name: 'Mañana', exact: true });
    if (info.project.name === 'telefono') await expect(titulo).toBeVisible();
    else await expect(titulo).toHaveCount(0);
    await revisarAccesibilidad(page);
  });

  test('un día que ya ven: «Las listas se abren el día de la clase.», agregar y cerrar', async ({ page }) => {
    await visit(page, enClases({ dia: datosClases().visto.dia }));
    await expect(dia(page).getByText('Las listas se abren el día de la clase.')).toBeVisible();
    for (const b of ['Agregar una clase', 'Cerrar este día']) await expect(boton(page, b)).toHaveCount(1);
  });

  // Cada tarjeta trae su forma de renglón y su ficha (su lugar elige cuál se ve): lo que dice se mira en el enlace.
  test('un día sin abrir: «Sin abrir» y «Abrir ya»', async ({ page }) => {
    await visit(page, enClases({ dia: datosClases().sinAbrir.dia }));
    await expect(tarjetas(page).first()).toContainText('Sin abrir');
    await expect(boton(page, 'Abrir ya')).toBeVisible();
    await revisarAccesibilidad(page);
  });

  test('un día después de lo armado no ofrece «Abrir ya» (el servidor lo rechazaría: `sePuedeAbrir`)', async ({ page }) => {
    await visit(page, enClases({ dia: datosClases().cerradoTarde.dia }));
    await expect(tarjetas(page).first()).toContainText('Sin abrir');
    await expect(boton(page, 'Abrir ya')).toHaveCount(0);
  });

  test('la tarde cerrada y una cancelada sola; «Agregar una clase» sigue (spec 353)', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.cerradoTarde.dia }));
    await expect(tarjetas(page)).toHaveCount(2);
    await expect(tarjeta(page, d.cerradoTarde.cancelada)).toHaveAccessibleName(/, Cancelada$/);
    await expect(dia(page).getByText('La tarde está cerrada.')).toBeVisible();
    await expect(dia(page).getByText(/La cerró/)).toHaveCount(0);
    await expect(boton(page, 'Volver a abrir la tarde')).toBeVisible();
    await expect(boton(page, 'Agregar una clase')).toBeVisible();
    await revisarAccesibilidad(page);
  });

  test('el día cerrado', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.cerradoTodo.dia }));
    await expect(dia(page).getByRole('heading', { name: `El ${d.cerradoTodo.nombre} el estudio está cerrado` })).toBeVisible();
    await expect(dia(page).getByText('Lo cerró Ximena.')).toBeVisible();
    await expect(boton(page, 'Volver a abrir el día')).toBeVisible();
    await expect(tarjetas(page)).toHaveCount(0);
    await revisarAccesibilidad(page);
  });

  test('un día sin clases', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.sinClases.dia }));
    await expect(dia(page).getByRole('heading', { name: 'No hay clases este día' })).toBeVisible();
    await expect(dia(page).getByText('Elige otro día arriba.')).toBeVisible();
    await expect(boton(page, 'Agregar una clase')).toBeVisible();
    await expect(boton(page, 'Cerrar este día')).toHaveCount(0);
    if (d.sinClases.descansa) {
      await visit(page, enClases({ dia: d.sinClases.descansa.dia }));
      await expect(dia(page).getByText(/el estudio descansa\.$/)).toBeVisible();
    }
  });

  test('sin poder leer: el error con «Intentar de nuevo»', async ({ page }) => {
    await visit(page, `${enClases({ dia: datosClases().hoy })}&fallar=dia`);
    await expect(dia(page).getByRole('alert')).toContainText('No pudimos cargar las clases');
    await expect(boton(page, 'Intentar de nuevo')).toBeVisible();
    await expect(boton(page, 'Cerrar este día')).toHaveCount(0);
  });

  test('por su lugar: fichas de tres o renglones, y a 1024 con el menú abierto la clase toma el lugar del día', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Anchos de computadora.');
    const d = datosClases();
    // Cuántas clases comparten el primer renglón de la rejilla.
    const enFila = async () => {
      const cajas = await tarjetas(page).evaluateAll((els) => els.filter((e) => !e.getAttribute('aria-label')?.startsWith('La que sigue')).map((e) => Math.round(e.getBoundingClientRect().top)));
      return cajas.filter((y) => y === cajas[0]).length;
    };
    await page.setViewportSize({ width: 1280, height: 800 });
    await visit(page, enClases({ dia: d.pasado.dia }));
    expect(await enFila()).toBeGreaterThan(1);
    await visit(page, enClases({ dia: d.pasado.dia, clase: d.pasado.ocho.id }));
    await expect(dia(page)).toBeVisible();
    expect(await enFila()).toBeGreaterThan(1);
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(dia(page)).toBeHidden();
    await expect(page.locator('[data-vista="clase"]')).toBeAttached();
    await visit(page, enClases({ dia: d.pasado.dia }));
    await expect(dia(page)).toBeVisible();
    expect(await enFila()).toBeGreaterThan(1);
  });

  test('sin lugar para la foto (390 con la letra «Más grande») no va', async ({ page }, info) => {
    test.skip(info.project.name !== 'telefono', 'Anchos de celular.');
    const d = datosClases();
    await page.setViewportSize({ width: 390, height: 844 });
    await visit(page, enClases({ dia: d.pasado.dia }));
    const foto = tarjeta(page, d.pasado.ocho).locator('[data-foto-coach]').first();
    await expect(foto).toBeVisible();
    await page.evaluate(() => document.documentElement.setAttribute('data-letra', 'mas-grande'));
    await expect(foto).toBeHidden();
  });

  for (const letra of ['normal', 'grande', 'mas-grande'] as const)
    test(`nada cortado, encimado ni tapado, con la letra «${letra}», con y sin la clase abierta`, async ({ page }, info) => {
      const d = datosClases();
      const anchos = info.project.name === 'telefono' ? [390, 768] : [1024, 1280, 1440];
      const rutas = [
        enClases({ dia: d.hoy }),
        enClases({ dia: d.lista.dia, clase: d.lista.id }),
        enClases({ dia: d.pasado.dia }),
        enClases({ dia: d.pasado.dia, clase: d.pasado.ocho.id }),
        enClases({ dia: d.reservar.dia }),
        enClases({ dia: d.sinAbrir.dia }),
        enClases({ dia: d.cerradoTarde.dia }),
        enClases({ dia: d.cerradoTarde.dia, clase: d.cerradoTarde.cancelada.id }),
        enClases({ dia: d.cerradoTodo.dia }),
      ];
      for (const ruta of rutas) {
        await visit(page, ruta);
        // La letra es de cada cuenta (Cuenta › Letra): aquí solo se cambia en la página, para no tocar la de la dueña.
        await page.evaluate((l) => document.documentElement.setAttribute('data-letra', l), letra);
        // Lo que entra (`Entra`) ya en su lugar.
        await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations === 1).map((a) => a.finished.catch(() => undefined))));
        for (const width of anchos) {
          await page.setViewportSize({ width, height: 900 });
          await nadaCortado(page);
        }
      }
    });
});

test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });
  test('ve el día sin cerrar, sin abrir ni agregar', async ({ page }) => {
    await visit(page, enClases({ dia: datosClases().sinAbrir.dia }));
    await expect(tarjetas(page).first()).toContainText('Sin abrir');
    for (const b of ['Abrir ya', 'Cerrar este día', 'Agregar una clase']) await expect(page.getByRole('button', { name: b })).toHaveCount(0);
  });
});

test.describe('Coach de Clases', () => {
  test.use({ storageState: COACH_CLASES });
  test('hoy solo su clase, con cuántas alumnas; un día sin las suyas lo dice', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.lista.dia }));
    await expect(tarjeta(page, d.lista)).toContainText('4 alumnas');
    await expect(tarjeta(page, d.lista).locator('[data-foto-coach]')).toHaveCount(0);
    await expect(tarjeta(page, d.tarde)).toHaveCount(0);
    for (const b of ['Cerrar este día', 'Agregar una clase']) await expect(page.getByRole('button', { name: b })).toHaveCount(0);
    await visit(page, enClases({ dia: d.coachSinClases.dia }));
    await expect(dia(page).getByRole('heading', { name: 'No diste clases este día' })).toBeVisible();
  });
});

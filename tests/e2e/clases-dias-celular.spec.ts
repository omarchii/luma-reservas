import { expect, test, type Page } from '@playwright/test';
import { fotoFija } from './capturas-comun';
import { DUENA, datosClases, enClases, revisarAccesibilidad, visit } from './helpers';

// Los días en celular y «Abrir ya» (plan de Hoy y Clases, B4).
const dia = (page: Page) => page.locator('[data-vista="dia"]');
const tira = (page: Page) => page.locator('[data-vista="dias"] [data-desliza]');
const elegido = (page: Page) => tira(page).locator('[aria-current="date"]');
const unDia = (page: Page, f: string) => tira(page).locator(`[data-dia="${f}"]`);
const volver = (page: Page) => page.getByRole('link', { name: 'Volver a hoy' });

/** Dónde quedó el elegido dentro de la tira, si se ve entero y cuánto asoma el anterior. */
const lugar = (page: Page) =>
  tira(page).evaluate((t) => {
    const el = t.querySelector('[aria-current="date"]')!;
    const caja = t.getBoundingClientRect();
    const suyo = el.getBoundingClientRect();
    const antes = el.previousElementSibling?.getBoundingClientRect();
    return {
      x: Math.round(suyo.left - caja.left),
      entero: suyo.width > 0 && suyo.left >= caja.left - 0.5 && suyo.right <= caja.right + 0.5,
      asoma: antes ? Math.round(Math.min(antes.right, caja.right) - Math.max(antes.left, caja.left)) : 0,
    };
  });
/** A la vista, entero y con un pedazo del anterior (la tira puede ir deslizándose). */
const aLaVista = (page: Page) => expect.poll(async () => { const l = await lugar(page); return l.entero && l.asoma >= 10; }).toBe(true);
/** Que la tira termine de deslizarse: al abrir Clases se ve recorrer hasta el elegido (crítica 1, 2026-12-15). */
const sinMoverse = (page: Page) =>
  expect
    .poll(() =>
      tira(page).evaluate(
        (t) =>
          new Promise<boolean>((ok) => {
            const x = t.scrollLeft;
            setTimeout(() => ok(Math.abs(t.scrollLeft - x) < 1), 200);
          }),
      ),
    )
    .toBe(true);
/** El primer día entero de la tira (el de la orilla, con el anterior asomado) y dónde queda. */
const primeroEntero = (t: Element) => {
  const caja = t.getBoundingClientRect();
  const a = [...t.querySelectorAll('[data-dia]')].find((e) => e.getBoundingClientRect().left >= caja.left + 10)!;
  return { dia: a.getAttribute('data-dia'), x: Math.round(a.getBoundingClientRect().left - caja.left) };
};

test.describe('la tira', () => {
  test.use({ storageState: DUENA });
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'telefono', 'Los días en celular.'));

  test('hoy elegido («HOY»), lo pasado y lo que no ven; marcada para que deslizar ahí no regrese de pantalla', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.hoy }));
    // El gesto no se prueba aquí: en Clases, sin una clase abierta, ya está apagado. Se prueba la marca que lee
    // `useRegresarDeslizando`.
    await expect(tira(page)).toBeVisible();
    await expect(elegido(page)).toHaveCount(1);
    await expect(elegido(page)).toContainText('HOY');
    await expect(unDia(page, d.pasado.dia)).toHaveAccessibleName(new RegExp(`^${d.pasado.nombre}( de [a-z]+)?, ya pasó$`));
    await expect(unDia(page, d.sinAbrir.dia)).toHaveAccessibleName(new RegExp(`^${d.sinAbrir.nombre}( de [a-z]+)?, las alumnas aún no lo ven$`));
    await expect(tira(page).getByRole('link').last()).toHaveAttribute('data-dia', d.armadoHasta);
    await expect(tira(page).getByRole('link')).toHaveCount(31 + Math.round((Date.parse(d.armadoHasta) - Date.parse(d.hoy)) / 86_400_000));
    await expect(volver(page)).toHaveCount(0);
    await aLaVista(page);
    await revisarAccesibilidad(page);
  });

  test('con «Reducir movimiento», al cargar ya está en su lugar: sin el código de la página se ve igual que con él', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const d = datosClases();
    for (const f of [d.hoy, d.pasado.dia, d.visto.dia, d.sinAbrir.dia, d.armadoHasta]) {
      // Sin los archivos de la página no revive: es lo que se ve mientras carga.
      await page.route('**/_next/static/**', (r) => (r.request().resourceType() === 'script' ? r.abort() : r.continue()));
      await page.goto(enClases({ dia: f }));
      await expect(tira(page)).toHaveAttribute('data-llegando', '');
      await expect(elegido(page)).toBeVisible();
      const antes = await lugar(page);
      await page.unroute('**/_next/static/**');
      await visit(page, enClases({ dia: f }));
      await expect(tira(page)).not.toHaveAttribute('data-llegando');
      const despues = await lugar(page);
      expect(antes.entero && antes.asoma >= 10, `${f}: ${JSON.stringify(antes)}`).toBe(true);
      expect(Math.abs(antes.x - despues.x), `${f}: de ${antes.x} a ${despues.x}`).toBeLessThanOrEqual(2);
    }
  });

  test('al abrir, se ve recorrerla una semana hasta hoy, desde donde la pinta el servidor: sin salto al revivir (crítica 1, 2026-12-15)', async ({ page }) => {
    const d = datosClases();
    const semanaAntes = new Date(Date.parse(d.hoy) - 7 * 86_400_000).toISOString().slice(0, 10);
    // Sin los archivos de la página no revive: es lo que se ve mientras carga.
    await page.route('**/_next/static/**', (r) => (r.request().resourceType() === 'script' ? r.abort() : r.continue()));
    await page.goto(enClases({ dia: d.hoy }));
    await expect(tira(page)).toHaveAttribute('data-llegando', '');
    const antes = await tira(page).evaluate(primeroEntero);
    expect(antes.dia).toBe(semanaAntes);
    await page.unroute('**/_next/static/**');
    // Dónde está la tira cuando empieza a deslizarse: igual que antes de revivir.
    await page.addInitScript(() => {
      const w = window as typeof window & { __arranque?: { dia: string | null; x: number } };
      const original = Element.prototype.scrollTo;
      Element.prototype.scrollTo = function (this: Element, ...args: unknown[]) {
        const o = args[0] as ScrollToOptions | undefined;
        if (!w.__arranque && this.hasAttribute('data-desliza') && typeof o === 'object' && o?.behavior === 'smooth') {
          // Como `primeroEntero` (lo de afuera no llega a la página).
          const caja = this.getBoundingClientRect();
          const a = [...this.querySelectorAll('[data-dia]')].find((e) => e.getBoundingClientRect().left >= caja.left + 10)!;
          w.__arranque = { dia: a.getAttribute('data-dia'), x: Math.round(a.getBoundingClientRect().left - caja.left) };
        }
        return (original as (...a: unknown[]) => void).apply(this, args);
      } as typeof original;
    });
    await visit(page, enClases({ dia: d.hoy }));
    await expect(tira(page)).not.toHaveAttribute('data-llegando');
    const arranque = await page.evaluate(() => (window as typeof window & { __arranque?: { dia: string | null; x: number } }).__arranque);
    expect(arranque?.dia).toBe(antes.dia);
    expect(Math.abs(arranque!.x - antes.x), `de ${antes.x} a ${arranque!.x}`).toBeLessThanOrEqual(2);
    await sinMoverse(page);
    await aLaVista(page);
    await expect(elegido(page)).toHaveAttribute('data-dia', d.hoy);
  });

  test('la foto de página entera no descoloca la tira (`fotoFija`): si no, la captura enseña otros días', async ({ page }, info) => {
    for (const f of [datosClases().visto.dia, datosClases().sinAbrir.dia]) {
      await visit(page, enClases({ dia: f }));
      await sinMoverse(page);
      const donde = () => tira(page).evaluate((t) => Math.round(t.scrollLeft));
      const antes = await donde();
      await fotoFija(page, info.outputPath(`${f}.png`), { fullPage: true });
      expect(await donde(), f).toBe(antes);
      await expect(elegido(page)).toBeInViewport({ ratio: 1 });
    }
  });

  test('al girar el aparato y regresar, el elegido sigue entero a la vista', async ({ page }) => {
    const antes = page.viewportSize()!;
    for (const f of [datosClases().visto.dia, datosClases().sinAbrir.dia]) {
      await visit(page, enClases({ dia: f }));
      for (const vista of [{ width: 768, height: 1024 }, antes]) {
        await page.setViewportSize(vista);
        await expect(elegido(page)).toBeInViewport({ ratio: 1 });
      }
    }
  });

  test('tocar otro día, «Volver a hoy» y Atrás: el elegido siempre a la vista', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.hoy }));
    await sinMoverse(page);
    await unDia(page, d.pasado.dia).click();
    await expect(elegido(page)).toHaveAttribute('data-dia', d.pasado.dia);
    await expect(dia(page)).toHaveAttribute('data-dia', d.pasado.dia);
    await aLaVista(page);
    await volver(page).click();
    await expect(dia(page)).toHaveAttribute('data-dia', d.hoy);
    await expect(volver(page)).toHaveCount(0);
    await expect(elegido(page)).toBeFocused();
    await aLaVista(page);
    await page.goBack();
    await expect(dia(page)).toHaveAttribute('data-dia', d.pasado.dia);
    await aLaVista(page);
    // De otra pantalla, Atrás la deja igual.
    await visit(page, '/panel');
    await page.goBack();
    await expect(dia(page)).toHaveAttribute('data-dia', d.pasado.dia);
    await aLaVista(page);
  });

  test('un día que ya se ve no mueve la tira; lo que el dedo recorrió se queda', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.hoy }));
    await sinMoverse(page);
    await aLaVista(page);
    const donde = () => tira(page).evaluate((t) => Math.round(t.scrollLeft));
    const antes = await donde();
    const siguiente = elegido(page).locator('xpath=following-sibling::a[2]');
    const f = await siguiente.getAttribute('data-dia');
    await siguiente.click();
    await expect(dia(page)).toHaveAttribute('data-dia', f!);
    await expect.poll(donde).toBe(antes);
    await tira(page).evaluate((t) => t.scrollTo({ left: 0, behavior: 'instant' }));
    await page.waitForTimeout(400);
    expect(await donde()).toBeLessThan(40);
  });

  test('al cerrar una clase, también si se llegó directo a ella, el día elegido está a la vista', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
    await expect(tira(page)).toBeHidden();
    await page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' }).click();
    await expect(tira(page)).toBeVisible();
    await aLaVista(page);
    await dia(page).locator(`a[href$="clase=${d.lista.id}"]`).click();
    await expect(tira(page)).toBeHidden();
    await page.goBack();
    await expect(tira(page)).toBeVisible();
    await aLaVista(page);
  });

  test('un día fuera de la tira: sale y se puede volver a hoy; uno muy lejos no la llena de días', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: '2001-03-10' }));
    await expect(tira(page).getByRole('link')).toHaveCount(15);
    await expect(elegido(page)).toHaveAttribute('data-dia', '2001-03-10');
    await aLaVista(page);
    await volver(page).click();
    await expect(dia(page)).toHaveAttribute('data-dia', d.hoy);
    await expect(elegido(page)).toBeFocused();
    await aLaVista(page);
  });

  test('con el teclado: una sola parada, las flechas pasan de día y Enter lo abre', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.hoy }));
    await sinMoverse(page);
    await expect(tira(page).locator('[tabindex="0"]')).toHaveCount(1);
    await elegido(page).focus();
    await page.keyboard.press('ArrowLeft');
    const ayer = elegido(page).locator('xpath=preceding-sibling::a[1]');
    await expect(ayer).toBeFocused();
    const f = (await ayer.getAttribute('data-dia'))!;
    await page.keyboard.press('Enter');
    await expect(dia(page)).toHaveAttribute('data-dia', f);
    await expect(elegido(page)).toHaveAttribute('data-dia', f);
    await expect(elegido(page)).toBeFocused();
    await page.keyboard.press('End');
    await expect(unDia(page, d.armadoHasta)).toBeFocused();
    await expect(unDia(page, d.armadoHasta)).toBeInViewport();
  });

  for (const letra of ['normal', 'grande', 'mas-grande'] as const)
    test(`nada cortado ni encimado, con la letra «${letra}»`, async ({ page }) => {
      const d = datosClases();
      for (const f of [d.hoy, d.pasado.dia, d.sinAbrir.dia]) {
        await visit(page, enClases({ dia: f }));
        await page.evaluate((l) => document.documentElement.setAttribute('data-letra', l), letra);
        for (const width of [320, 390, 768]) {
          await page.setViewportSize({ width, height: 900 });
          const fallas = await page.locator('[data-vista="dias"]').evaluate((raiz) => {
            const malas: string[] = [];
            if (document.documentElement.scrollWidth > document.documentElement.clientWidth) malas.push('la página se desliza a lo ancho');
            const todo = raiz.getBoundingClientRect();
            const mes = raiz.querySelector('p')!.getBoundingClientRect();
            const texto = raiz.querySelector('a:not([data-dia])');
            const titulo = raiz.querySelector('h1')!.getBoundingClientRect();
            if (mes.right > todo.right + 0.6 || titulo.right > todo.right + 0.6) malas.push('el mes o la fecha se salen');
            if (texto) {
              // Lo que se ve de la liga (su alto para el dedo sí puede pasar por encima).
              const r = document.createRange();
              r.selectNodeContents(texto);
              const t = r.getBoundingClientRect();
              if (t.right > todo.right + 0.6) malas.push('«Volver a hoy» se sale');
              if (Math.min(t.right, mes.right) - Math.max(t.left, mes.left) > 0.6 && Math.min(t.bottom, mes.bottom) - Math.max(t.top, mes.top) > 0.6) malas.push('«Volver a hoy» encima del mes');
              if (t.bottom > titulo.top + 1) malas.push('«Volver a hoy» encima de la fecha');
            }
            for (const a of raiz.querySelectorAll('[data-dia]')) {
              const suyo = a.getBoundingClientRect();
              for (const hijo of a.children) {
                const h = hijo.getBoundingClientRect();
                if (h.left < suyo.left - 0.6 || h.right > suyo.right + 0.6) malas.push(`«${hijo.textContent}» no cabe en su botón`);
              }
            }
            return malas;
          });
          expect(fallas, `${f} a ${width}`).toEqual([]);
          await aLaVista(page);
        }
      }
    });
});

test.describe('«Abrir ya»', () => {
  test.use({ storageState: DUENA });
  const hoja = (page: Page, nombre: string) => page.getByRole('dialog', { name: `¿Abrir ya el ${nombre}?` });
  const boton = (page: Page) => dia(page).getByRole('button', { name: 'Abrir ya', exact: true });
  /** El botón de la hoja con «Solo» (crítica 1, vuelta 2). */
  const si = (nombre: string) => `Abrir el ${nombre}`;
  const equis = (h: ReturnType<typeof hoja>) => h.getByRole('button', { name: 'Cerrar', exact: true });

  // En celular y en computadora (ahí la hoja es un cuadro al centro). No gasta estado: nada llega al servidor.
  test('pregunta con la pista en «Solo»; la ✕ no cambia nada', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.sinAbrir.dia }));
    await boton(page).click();
    const h = hoja(page, d.sinAbrir.nombre);
    await expect(h.getByText('Se abre hoy', { exact: true })).toBeVisible();
    await expect(h.getByRole('button', { name: si(d.sinAbrir.nombre) })).toBeVisible();
    await expect(h.getByRole('button', { name: 'No, todavía no' })).toHaveCount(0);
    // La pista sale si quedan días sin abrir antes; cuáles quedan depende de lo que otras pruebas ya abrieron.
    const pista = h.getByRole('radiogroup', { name: 'Qué días se abren' });
    if ((await pista.count()) > 0) {
      await expect(pista.getByRole('radio', { name: `Solo el ${d.sinAbrir.nombre}` })).toBeChecked();
      await pista.getByRole('radio', { name: /^Desde el / }).click();
      await expect(h.getByText('Se abren hoy', { exact: true })).toBeVisible();
      await expect(h.getByRole('button', { name: /^Abrir los .+ días$/ })).toBeVisible();
      await pista.getByRole('radio', { name: `Solo el ${d.sinAbrir.nombre}` }).click();
    }
    await revisarAccesibilidad(page);
    // Entera en la pantalla.
    const caja = (await h.boundingBox())!;
    const pantalla = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
    expect(caja.x >= 0 && caja.y >= 0 && caja.x + caja.width <= pantalla.w + 1 && caja.y + caja.height <= pantalla.h + 1, JSON.stringify(caja)).toBe(true);
    await equis(h).click();
    await expect(h).toBeHidden();
    await expect(boton(page)).toBeFocused();
    await expect(dia(page).locator('a[href*="clase="]').first()).toContainText('Sin abrir');
  });

  test('sin internet: solo el error, en la hoja, y se puede volver a intentar', async ({ page, context }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.sinAbrir.dia }));
    await boton(page).click();
    const h = hoja(page, d.sinAbrir.nombre);
    await context.setOffline(true);
    try {
      await h.getByRole('button', { name: si(d.sinAbrir.nombre) }).click();
      await expect(h.getByRole('alert')).toHaveText('No se pudo abrir. Revisa tu internet y vuelve a intentar.');
    } finally {
      await context.setOffline(false);
    }
    await expect(h.getByText(/^Se abren? hoy$/)).toBeVisible();
    await expect(h.getByRole('button', { name: si(d.sinAbrir.nombre) })).toBeEnabled();
    await expect(dia(page)).toBeAttached(); // no cayó en la pantalla de error
    await equis(h).click();
    await expect(h).toBeHidden();
  });

  test('dos toques piden una vez, y si se cierra mientras guarda el resultado sale en un aviso', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.sinAbrir.dia }));
    let pedidas = 0;
    let soltar = () => {};
    const espera = new Promise<void>((ok) => (soltar = ok));
    await page.route('**/panel/clases**', async (r) => {
      if (r.request().method() !== 'POST') return r.continue();
      pedidas += 1;
      await espera;
      await r.abort();
    });
    await boton(page).click();
    const h = hoja(page, d.sinAbrir.nombre);
    await h.getByRole('button', { name: si(d.sinAbrir.nombre) }).dblclick();
    await expect(h.getByRole('button', { name: 'Abriendo…' })).toBeVisible();
    // Mientras guarda, sin ✕ (c1-c.js:127).
    await expect(equis(h)).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(h).toBeHidden();
    soltar();
    await expect(page.getByText(`No se pudo abrir el ${d.sinAbrir.nombre}. Revisa tu internet y vuelve a intentar.`)).toBeVisible();
    expect(pedidas).toBe(1);
  });

  test.describe('abre de verdad', () => {
    // Gasta el día `abrirYa` para siempre: un reintento lo encontraría ya abierto y fallaría por eso, no por un error.
    test.describe.configure({ retries: 0 });
    // Un solo día y cuatro pestañas (la misma cuenta): las cuatro tenían la hoja abierta antes de que nadie lo abriera.
    test('abre el día aunque se cierre la hoja; con la respuesta perdida, reintentar es «Listo»; a quien llega después se le dice que ya lo ven', async ({ page, context }, info) => {
      test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora (la primera, a 390).');
      const d = datosClases();
      const LISTO = `Listo. Las alumnas ya pueden reservar el ${d.abrirYa.nombre}.`;
      /** «Abrir ya» del día en la página, aunque la hoja lo tape para el lector. */
      const enLaPagina = (p: Page) => dia(p).locator('button', { hasText: /^Abrir ya$/ });
      const diaDeArriba = (p: Page) => p.getByRole('navigation', { name: 'Días de esta semana' }).locator('[aria-current="date"]');
      const conHoja = async (p: Page) => {
        await visit(p, enClases({ dia: d.abrirYa.dia }));
        await boton(p).click();
        await expect(hoja(p, d.abrirYa.nombre)).toBeVisible();
        return hoja(p, d.abrirYa.nombre);
      };
      const [perdida, sinRepetir, tarde] = [await context.newPage(), await context.newPage(), await context.newPage()];
      /** El servidor contesta y la respuesta no llega. */
      const perderRespuestas = (p: Page) =>
        p.route('**/panel/clases**', async (r) => {
          if (r.request().method() !== 'POST') return r.continue();
          await r.fetch();
          await r.abort();
        });
      const hPerdida = await conHoja(perdida);
      const hSinRepetir = await conHoja(sinRepetir);
      const hTarde = await conHoja(tarde);

      // 1. Se cierra con Escape mientras guarda: el «Listo» sale igual y el foco, que estaba en «Abrir ya», va al día.
      await page.bringToFront();
      await page.setViewportSize({ width: 390, height: 844 });
      const h = await conHoja(page);
      let soltar = () => {};
      const espera = new Promise<void>((ok) => (soltar = ok));
      await page.route('**/panel/clases**', async (r) => {
        if (r.request().method() === 'POST') await espera;
        await r.continue();
      });
      await h.getByRole('button', { name: si(d.abrirYa.nombre) }).click();
      await page.keyboard.press('Escape');
      await expect(h).toBeHidden();
      soltar();
      await expect(page.getByText(LISTO)).toBeVisible();
      await expect(page.getByRole('button', { name: 'Deshacer' })).toHaveCount(0);
      await expect(dia(page).locator('a[href*="clase="]').first()).not.toContainText('Sin abrir');
      await expect(enLaPagina(page)).toHaveCount(0);
      await expect(elegido(page)).toBeFocused();

      // 2. El servidor contesta y la respuesta no llega: lo dice y la hoja se queda; reintentar es «Listo» y, al irse la hoja,
      // la pantalla de atrás se pone al día.
      await perdida.bringToFront();
      await perderRespuestas(perdida);
      await hPerdida.getByRole('button', { name: si(d.abrirYa.nombre) }).click();
      await expect(hPerdida.getByRole('alert')).toHaveText('No se pudo abrir. Revisa tu internet y vuelve a intentar.');
      await perdida.unroute('**/panel/clases**');
      await hPerdida.getByRole('button', { name: si(d.abrirYa.nombre) }).click();
      await expect(perdida.getByText(LISTO)).toBeVisible();
      await expect(hPerdida).toBeHidden();
      await expect(enLaPagina(perdida)).toHaveCount(0);
      await expect(diaDeArriba(perdida)).toBeFocused();

      // 3. Lo mismo, pero cierran sin reintentar: la pantalla de atrás se pone al día sola.
      await sinRepetir.bringToFront();
      await perderRespuestas(sinRepetir);
      await hSinRepetir.getByRole('button', { name: si(d.abrirYa.nombre) }).click();
      await expect(hSinRepetir.getByRole('alert')).toHaveText('No se pudo abrir. Revisa tu internet y vuelve a intentar.');
      await equis(hSinRepetir).click();
      await expect(hSinRepetir).toBeHidden();
      await expect(enLaPagina(sinRepetir)).toHaveCount(0);
      await expect(diaDeArriba(sinRepetir)).toBeFocused();

      // 4. Sin un intento perdido, es de alguien más: el texto del servidor y, al cerrar, la pantalla de atrás también al día.
      await tarde.bringToFront();
      await hTarde.getByRole('button', { name: si(d.abrirYa.nombre) }).click();
      await expect(hTarde.getByRole('alert')).toHaveText('Las alumnas ya ven ese día.');
      await equis(hTarde).click();
      await expect(hTarde).toBeHidden();
      await expect(enLaPagina(tarde)).toHaveCount(0);
      await expect(diaDeArriba(tarde)).toBeFocused();
    });
  });
});

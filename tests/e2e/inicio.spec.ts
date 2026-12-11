import { expect, test, type Page } from '@playwright/test';
import { studioInstant, timeLabel } from '../../src/lib/booking/time';
import { HREF_SEMANA, hrefDeClase, hrefDelDia } from '../../src/lib/equipo/inicio/enlaces';
import { fechaLarga, nombreDelDia } from '../../src/lib/equipo/inicio/fechas';
import { GENERIC_ERROR, NETWORK_ERROR } from '../../src/lib/messages';
import { COACH_INICIO, DUENA, RECEPCION, datosDelInicio, inicioListo, revisarAccesibilidad, visit } from './helpers';

// El Inicio del panel (spec del panel, parte 2, sección 5). Cada pieza tiene su `describe`; lo que debe salir (nombres,
// horas y clases) lo deja scripts/e2e-inicio.ts en tests/e2e/fixtures/inicio.json (`datosDelInicio()`, helpers.ts). Las
// pruebas que gastan estado («Ya lo vi», «Ya se enteró») corren solo en el proyecto `computadora`.

const SALUDO = /^(Buenos días|Buenas tardes|Buenas noches), /;

test.describe('La foto y el saludo', () => {
  test.describe('Gerencia', () => {
    test.use({ storageState: DUENA });
    test('la fecha, el saludo y la frase del día', async ({ page }) => {
      await visit(page, '/panel');
      await expect(page.getByRole('main').getByText(fechaLarga(datosDelInicio().hoy), { exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^(Buenos días|Buenas tardes|Buenas noches), Ximena\.$/);
      await expect(page.getByText(/^\d+ clases? · van \d+ de \d+ lugares$|^Hoy hay \d+ clases? y van \d+ de \d+ lugares\./).filter({ visible: true })).toHaveCount(1);
    });
  });

  test.describe('Recepción', () => {
    test.use({ storageState: RECEPCION });
    test('ve el día de todo el estudio', async ({ page }) => {
      await visit(page, '/panel');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(/, Recepción\.$/);
      await expect(page.getByText(/^\d+ clases? · van |^Hoy hay \d+ clases? y van /).filter({ visible: true })).toHaveCount(1);
    });
  });

  test.describe('Coach', () => {
    test.use({ storageState: COACH_INICIO });
    test('cuenta solo sus clases', async ({ page }, info) => {
      await visit(page, '/panel');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(SALUDO);
      const frase = info.project.name === 'computadora' ? /^Hoy das \d+ clases? y van \d+ de \d+ lugares\./ : /^\d+ clases? · van \d+ de \d+ lugares$/;
      await expect(page.getByText(frase).filter({ visible: true })).toHaveCount(1);
    });
    test('sin números ni seguimiento', async ({ page }) => {
      await visit(page, '/panel');
      await inicioListo(page);
      await expect(page.getByRole('heading', { name: /^Para seguimiento/ })).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Cómo va el estudio' })).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Lo último' })).toHaveCount(0);
    });
    test('sin problemas de accesibilidad', async ({ page }) => {
      await visit(page, '/panel');
      await inicioListo(page);
      await revisarAccesibilidad(page);
    });
  });

  test.describe('Cargando y sin poder cargar', () => {
    test.use({ storageState: DUENA });
    test('el error del día dice qué hacer y «Intentar de nuevo»', async ({ page }) => {
      await visit(page, '/panel/muestrario/inicio?estado=error');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(SALUDO);
      await expect(page.getByRole('alert').filter({ hasText: 'No pudimos cargar tu día' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Intentar de nuevo' })).toBeEnabled();
      await revisarAccesibilidad(page);
    });
    test('una sección con un título para cada ancho se llama como el que se ve', async ({ page }, info) => {
      await visit(page, '/panel/muestrario/inicio?estado=clases');
      const [seVe, noSeVe] = info.project.name === 'computadora' ? ['Las clases de hoy', 'Las clases que siguen'] : ['Las clases que siguen', 'Las clases de hoy'];
      await expect(page.getByRole('region', { name: seVe, exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: seVe, exact: true })).toBeVisible();
      await expect(page.getByText(noSeVe, { exact: true })).toBeHidden();
    });
    test('una sección que falló se vuelve a pedir sola, sin perder el foco', async ({ page }) => {
      await visit(page, '/panel/muestrario/inicio?estado=seccion');
      const seccion = page.getByRole('region', { name: 'Lo último' });
      const reintentar = seccion.getByRole('button', { name: 'Intentar de nuevo' });
      await expect(seccion.getByRole('alert')).toHaveText(GENERIC_ERROR);

      // Vuelve a fallar (sin internet): lo dice y el foco sigue en la liga.
      await page.route('**/panel/muestrario/inicio**', (r) => (r.request().method() === 'POST' ? r.abort() : r.fallback()));
      await reintentar.click();
      await expect(seccion.getByRole('alert')).toHaveText(NETWORK_ERROR);
      await expect(reintentar).toBeEnabled();
      await expect(reintentar).toBeFocused();

      // Ahora sí: el error y la liga se van (la liga se queda mientras carga) y el foco no se pierde.
      await page.unroute('**/panel/muestrario/inicio**');
      await reintentar.click();
      await expect(page.getByRole('button', { name: 'Intentar de nuevo' })).toHaveCount(0);
      await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
      await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('main'))).toBe(true);
    });
  });
});

test.describe('Te esperan', () => {});

test.describe('Hacer algo', () => {});

test.describe('Para celebrar hoy', () => {});

test.describe('Las clases de hoy', () => {
  /** La clase de hoy de la coach del Inicio (Valeria), que ya empezó: su liga, por su dirección. */
  const suya = (page: Page) => page.locator(`a[href="${hrefDeClase({ id: datosDelInicio().claseDeHoy.id, localDate: datosDelInicio().hoy })}"]`);
  const titulo = (proyecto: string) => (proyecto === 'computadora' ? 'Las clases de hoy' : 'Las clases que siguen');

  test.describe('Gerencia', () => {
    test.use({ storageState: DUENA });
    test('las de hoy, con su coach, y a dónde lleva cada una', async ({ page }, info) => {
      await visit(page, '/panel');
      const { claseDeHoy, hoy } = datosDelInicio();
      const seccion = page.getByRole('region', { name: titulo(info.project.name), exact: true });
      await expect(seccion).toBeVisible();
      // Dura 50 minutos: si la corrida pasa de ahí, en celular ya no sale.
      const sigueEnPie = Date.now() < studioInstant(hoy, claseDeHoy.hora).getTime() + 45 * 60_000;
      if (info.project.name === 'computadora' || sigueEnPie) {
        await expect(suya(page)).toBeVisible();
        await expect(suya(page)).toHaveAccessibleName(new RegExp(`^${timeLabel(claseDeHoy.hora)}, con Valeria, `));
      }
      const [seVe, href] = info.project.name === 'computadora' ? ['Ver la semana', HREF_SEMANA] : ['Ver todo el día', hrefDelDia(hoy)];
      await expect(seccion.getByRole('link', { name: seVe })).toHaveAttribute('href', href);
      await expect(seccion.getByRole('link', { name: /^Ver / })).toHaveCount(1);
    });
  });

  test.describe('Coach', () => {
    test.use({ storageState: COACH_INICIO });
    test('solo las suyas, con sus alumnas', async ({ page }, info) => {
      await visit(page, '/panel');
      const seccion = page.getByRole('region', { name: 'Tus clases de hoy', exact: true });
      await expect(seccion).toBeVisible();
      const clases = seccion.locator('li a');
      await expect(clases).toHaveCount(1);
      await expect(clases).toHaveAttribute('href', (await suya(page).getAttribute('href'))!);
      await expect(clases).toHaveAttribute('aria-label', /^\d+:\d\d [AP]M, (5 alumnas|Llegaron 5)/);
      await expect(seccion.getByRole('link', { name: 'Ver todo el día' })).toHaveCount(0);
      await expect(seccion.getByRole('link', { name: 'Ver la semana' })).toHaveCount(info.project.name === 'computadora' ? 1 : 0);
    });
  });

  test.describe('a una hora fija', () => {
    test.use({ storageState: DUENA });
    test('en celular, las que no han terminado; en computadora, todas', async ({ page }, info) => {
      await visit(page, '/panel/muestrario/inicio?estado=hoy&que=terminadas');
      const seccion = page.getByRole('region', { name: titulo(info.project.name), exact: true });
      const enCompu = info.project.name === 'computadora';
      await expect(seccion.getByRole('listitem')).toHaveCount(enCompu ? 6 : 0);
      await expect(seccion.getByText('Ya terminaron las clases de hoy.')).toBeVisible({ visible: !enCompu });
      await visit(page, '/panel/muestrario/inicio?estado=hoy&que=cancelada');
      await expect(seccion.getByRole('listitem')).toHaveCount(6);
      await expect(seccion.getByRole('link', { name: '10:00 AM, con José, Cancelada' })).toBeVisible();
      await revisarAccesibilidad(page);
    });
    test('nada se corta ni se encima, con nombres largos, en ningún ancho ni con la letra «Más grande»', async ({ page }, info) => {
      const anchos = info.project.name === 'computadora' ? [1024, 1280, 1440] : [320, 390, 768];
      for (const que of ['largo', 'terminadas', 'cancelada']) {
        for (const quien of ['estudio', 'coach']) {
          await visit(page, `/panel/muestrario/inicio?estado=hoy&que=${que}&quien=${quien}`);
          // Cuánto debe haber a la vista: si no, la medida pasaría sin medir nada. Terminadas, en celular va solo la frase.
          const soloLaFrase = que === 'terminadas' && info.project.name !== 'computadora';
          const aLaVista = { clases: soloLaFrase ? 0 : quien === 'coach' ? 3 : 6, frases: soloLaFrase ? 1 : 0, dias: quien === 'coach' ? 7 : 0 };
          for (const letra of ['normal', 'mas-grande']) {
            await page.evaluate((l) => void (document.documentElement.dataset.letra = l), letra);
            for (const width of anchos) {
              await page.setViewportSize({ width, height: 900 });
              expect(await medir(page), `${que}, ${quien}, ${width}, ${letra}`).toEqual({ aLaVista, malos: [] });
            }
          }
        }
      }
    });
  });
});

/**
 * Cuántas clases, frases de vacío y días de la semana hay a la vista, y (`malos`) los textos que se salen de su tarjeta o de su
 * píldora, que tapan a otro de ahí mismo o que no tienen letra que medir.
 */
const medir = (page: Page) =>
  page.evaluate(() => {
    const malos: string[] = [];
    const TIPOS = { clases: 'main section li > a', frases: 'main section [data-vacio]', dias: 'main section [data-dia]' };
    const aLaVista = { clases: 0, frases: 0, dias: 0 };
    for (const caja of document.querySelectorAll(Object.values(TIPOS).join())) {
      const c = caja.getBoundingClientRect();
      if (!c.width) continue;
      for (const tipo of Object.keys(TIPOS) as (keyof typeof TIPOS)[]) if (caja.matches(TIPOS[tipo])) aLaVista[tipo]++;
      const textos: { t: string; r: DOMRect }[] = [];
      const ver = document.createTreeWalker(caja, NodeFilter.SHOW_TEXT);
      while (ver.nextNode()) {
        const rango = document.createRange();
        rango.selectNodeContents(ver.currentNode);
        for (const r of rango.getClientRects()) if (r.width > 1) textos.push({ t: ver.currentNode.textContent!, r });
      }
      if (!textos.length) malos.push('una caja sin texto');
      for (const [i, { t, r }] of textos.entries()) {
        if (r.left < c.left - 0.5 || r.right > c.right + 0.5 || r.top < c.top - 0.5 || r.bottom > c.bottom + 0.5) malos.push(`se sale: ${t}`);
        for (const o of textos.slice(i + 1)) {
          const ancho = Math.min(r.right, o.r.right) - Math.max(r.left, o.r.left);
          const alto = Math.min(r.bottom, o.r.bottom) - Math.max(r.top, o.r.top);
          if (ancho > 1 && alto > 6) malos.push(`se enciman: ${t} y ${o.t}`);
        }
      }
    }
    if (document.documentElement.scrollWidth > innerWidth) malos.push('la página se mueve de lado');
    return { aLaVista, malos };
  });

test.describe('La semana de la coach', () => {
  test.use({ storageState: COACH_INICIO });
  test('siete días con HOY marcado y lo mismo en palabras', async ({ page }) => {
    await visit(page, '/panel');
    const seccion = page.getByRole('region', { name: /^Tu semana · \d+ clases?$/ });
    await expect(seccion).toBeVisible();
    await expect(seccion.locator('[data-dia]')).toHaveCount(7);
    const { hoy } = datosDelInicio();
    await expect(seccion.locator('[data-hoy]')).toHaveText(/^HOY[1-9]\d*$/);
    await expect(seccion.locator('[data-hoy]')).toHaveAttribute('data-dia', hoy);
    await expect(seccion.getByRole('img', { name: 'Tus clases de la semana' })).toBeVisible();
    await expect(seccion.getByText(new RegExp(`^Das clase .*el ${nombreDelDia(hoy)} en la `))).toBeVisible();
  });
  test('sin clases en la semana, lo dice', async ({ page }) => {
    await visit(page, '/panel/muestrario/inicio?estado=hoy&quien=coach&que=vacio');
    await expect(page.getByRole('region', { name: 'Tu semana', exact: true }).getByText('No tienes clases esta semana.')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Tus clases de hoy' }).getByText('Hoy no das clases.')).toBeVisible();
    await revisarAccesibilidad(page);
  });
});

test.describe('Para seguimiento', () => {});

test.describe('Cómo va el estudio', () => {});

test.describe('Lo último', () => {});

test.describe('Las hojas del Inicio', () => {});

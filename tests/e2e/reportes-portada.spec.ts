import { expect, test, type Page } from '@playwright/test';
import { fotoFija } from './capturas-comun';
import { DUENA, RECEPCION, nadaCortado, revisarAccesibilidad, visit } from './helpers';

// La portada de Reportes, la página de verdad (con lo que haya en la base), y su lugar en el menú, «Más» y el buscador.
const PORTADA = '/panel/reportes';
const muestra = (estado: string) => `/panel/muestrario/reportes?parte=portada&estado=${estado}`;
const tarjeta = (page: Page, cual: 'clases' | 'alumnas' | 'paquetes') => page.locator(`#portada-${cual}`);

test.describe('la portada, con Gerencia', () => {
  test.skip(!!process.env.CAPTURAS, 'Las fotos van abajo');
  test.use({ storageState: DUENA });

  test('se llega por el menú (en celular, por «Más»); cada tarjeta lleva a su parte y Atrás regresa', async ({ page }, info) => {
    const compu = info.project.name === 'computadora';
    await visit(page, '/panel');
    if (!compu) await page.getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name: /^Más/ }).click();
    await page.getByRole('navigation', { name: compu ? 'Menú principal' : 'Más secciones' }).getByRole('link', { name: 'Reportes' }).click();
    await expect(page).toHaveURL(new RegExp(`${PORTADA}$`));
    await expect(page.getByRole('heading', { level: 1, name: 'Reportes' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Dónde estás' })).toHaveCount(0);
    if (compu) await expect(page.getByRole('navigation', { name: 'Menú principal' }).getByRole('link', { name: 'Reportes' })).toHaveAttribute('aria-current', 'page');

    for (const [cual, titulo] of [['clases', 'Clases'], ['alumnas', 'Alumnas'], ['paquetes', 'Paquetes']] as const) {
      await tarjeta(page, cual).click();
      await expect(page).toHaveURL(new RegExp(`${PORTADA}/${cual}`));
      await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible();
      if (compu) await page.getByRole('navigation', { name: 'Dónde estás' }).getByRole('link', { name: 'Reportes' }).click();
      else await page.goBack();
      await expect(page.getByRole('heading', { level: 1, name: 'Reportes' })).toBeVisible();
    }
  });

  test('si una parte no carga, las otras siguen; se intenta de nuevo sin perder el foco y, si ya cargó, pasa a su tarjeta', async ({ page }) => {
    await visit(page, `${PORTADA}?fallar=alumnas`);
    await expect(page.locator('main').getByRole('alert')).toHaveText('Esta parte no cargó.');
    await expect(tarjeta(page, 'clases')).toBeVisible();
    await expect(tarjeta(page, 'paquetes')).toBeVisible();
    await expect(tarjeta(page, 'alumnas')).toHaveCount(0);
    const otra = page.getByRole('button', { name: 'Intentar de nuevo' });
    const respuesta = page.waitForResponse((r) => r.url().includes('fallar=alumnas') && r.url().includes('_rsc'));
    await otra.press('Enter');
    await respuesta;
    await expect(otra).toBeFocused();
    await expect(page.locator('main').getByRole('alert')).toHaveText('Esta parte no cargó.');

    // La siguiente vez sí contesta: a la petición se le quita la falla de prueba.
    await page.route(/fallar=alumnas.*_rsc/, (ruta) => ruta.continue({ url: ruta.request().url().replace('fallar=alumnas', 'fallar=nada') }));
    await expect(otra).toBeEnabled();
    await otra.press('Enter');
    await expect(tarjeta(page, 'alumnas')).toBeFocused();
    await expect(page.locator('main').getByRole('alert')).toHaveCount(0);
  });

  test('de 600 a 767 px, una tarjeta debajo de otra; desde 768, Alumnas y Renovación a la par', async ({ page }) => {
    for (const estado of ['portada', 'portada-solo-alumnas', 'carga-portada']) {
      await visit(page, muestra(estado));
      const tarjetas = page.locator(estado === 'carga-portada' ? 'main section' : 'main a[id^="portada-"]');
      await expect(tarjetas).toHaveCount(estado === 'portada-solo-alumnas' ? 2 : 3);
      for (const [ancho, unaSola] of [[600, true], [767, true], [768, false]] as const) {
        await page.setViewportSize({ width: ancho, height: 900 });
        const [a, b] = await tarjetas.evaluateAll((els) => els.slice(-2).map((el) => el.getBoundingClientRect().left));
        expect(a === b, `${estado} a ${ancho}`).toBe(unaSola);
      }
    }
  });

  test('en una columna, bajo «Ver alumnas» queda el mismo aire que arriba de «Alumnas»', async ({ page }) => {
    await visit(page, muestra('portada'));
    for (const ancho of [600, 767]) {
      await page.setViewportSize({ width: ancho, height: 900 });
      const [arriba, abajo] = await tarjeta(page, 'alumnas').evaluate((t) => {
        const letra = (el: Element) => {
          const r = document.createRange();
          r.selectNodeContents(el);
          return r.getBoundingClientRect();
        };
        const [caja, ver] = [t.getBoundingClientRect(), [...t.children].at(-1)!];
        return [letra(t.querySelector('p')!).top - caja.top, caja.bottom - letra(ver.firstChild!.parentElement!).bottom];
      });
      expect.soft(Math.abs(abajo - arriba), `a ${ancho}: ${arriba} arriba y ${abajo} abajo`).toBeLessThanOrEqual(2); // las dos letras no miden igual
    }
  });

  test('cargando, cada tarjeta mide lo que la suya ya con datos', async ({ page }) => {
    const ANCHOS = [390, 600, 768, 1024, 1101, 1280, 1440];
    const altos = async (estado: string, tarjetas: string) => {
      await visit(page, muestra(estado));
      const salen: number[][] = [];
      for (const ancho of ANCHOS) {
        await page.setViewportSize({ width: ancho, height: 900 });
        salen.push(await page.locator(tarjetas).evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height)));
      }
      return salen;
    };
    const huesos = await altos('carga-portada', 'main section');
    const deVerdad = await altos('portada-comun', 'main a[id^="portada-"]');
    for (const [i, ancho] of ANCHOS.entries()) {
      expect(huesos[i], `a ${ancho}`).toHaveLength(3);
      for (const [j, cual] of ['Ocupación', 'Alumnas', 'Renovación'].entries())
        expect.soft(Math.abs(huesos[i][j] - deVerdad[i][j]), `${cual} a ${ancho}: ${huesos[i][j]} y ${deVerdad[i][j]}`).toBeLessThanOrEqual(1);
    }
  });

  test('si no carga la página, lo dice y se puede intentar de nuevo', async ({ page }) => {
    await visit(page, `${PORTADA}?fallar=pagina`);
    await expect(page.getByRole('heading', { level: 1, name: 'Reportes' })).toBeVisible();
    const otraVez = page.waitForRequest((r) => r.url().includes('fallar=pagina') && r.url().includes('_rsc'));
    await page.getByRole('button', { name: 'Intentar de nuevo' }).click();
    await otraVez;
    await expect(page.getByText('No pudimos cargar los reportes')).toBeVisible();
  });

  test('accesible, con datos y con cada tarjeta que puede fallar o venir vacía', async ({ page }) => {
    await visit(page, PORTADA);
    await revisarAccesibilidad(page);
    for (const estado of ['portada', 'p1-portada', 'p2-sin', 'portada-nuevo', 'portada-mal-paquetes']) {
      await visit(page, muestra(estado));
      await expect(page.getByRole('heading', { level: 1, name: 'Reportes' })).toBeVisible();
      await revisarAccesibilidad(page);
    }
  });
});

test.describe('la portada, con Recepción', () => {
  test.skip(!!process.env.CAPTURAS, 'Las fotos van abajo');
  test.use({ storageState: RECEPCION });

  test('sin «Ver los reportes» no sale en el menú y por la dirección le sale sin acceso', async ({ page }, info) => {
    await visit(page, '/panel');
    if (info.project.name === 'telefono') {
      await page.getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name: /^Más/ }).click();
      await expect(page.getByRole('navigation', { name: 'Más secciones' }).getByRole('link', { name: 'Ajustes' })).toBeVisible();
    } else await expect(page.getByRole('navigation', { name: 'Menú principal' }).getByRole('link', { name: 'Alumnas' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Reportes', exact: true })).toHaveCount(0);
    for (const direccion of [PORTADA, `${PORTADA}/clases`]) {
      await visit(page, direccion);
      await expect(page.getByText('Esta parte no está en tu cuenta')).toBeVisible();
      // Sin «dónde estás» ni ✕: no se regresa a una parte que no tiene.
      await expect(page.getByRole('navigation', { name: 'Dónde estás' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' })).toHaveCount(0);
    }
  });
});

test.describe('fotos: el menú y «Más»', () => {
  test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
  test.use({ storageState: DUENA });

  // Como `menu`, punto 12 del dibujo. Los números son los de la base de prueba: aquí se compara el menú.
  test('Reportes en su lugar', async ({ page }, info) => {
    const salida = process.env.CAP_SALIDA ?? 'fidelidad/panel';
    const compu = info.project.name === 'computadora';
    for (const [ancho, alto] of compu ? [[1280, 800], [1024, 768], [1920, 1080]] : [[390, 844], [390, 667], [768, 1024]]) {
      await page.setViewportSize({ width: ancho, height: alto });
      await visit(page, PORTADA);
      await expect(page.getByRole('heading', { level: 1, name: 'Reportes' })).toBeVisible();
      if (!compu) {
        await page.getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name: /^Más/ }).click();
        await expect(page.getByRole('dialog', { name: 'Más' })).toBeVisible();
      } else await nadaCortado(page.getByRole('navigation', { name: 'Menú principal' }), 'a');
      await fotoFija(page, `${salida}/${alto === 667 ? '390x667' : ancho}/reportes-mas.png`);
    }
  });
});

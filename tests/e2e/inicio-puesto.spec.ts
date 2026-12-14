import { expect, test, type Locator } from '@playwright/test';
import { MENU_COOKIE } from '../../src/lib/panel/menu-cookie';
import { DUENA, INICIO_PUESTO_DATOS, REDES, inicioListo, revisarAccesibilidad, visit } from './helpers';

// El Inicio de un puesto sin clases ni alumnas (spec del panel, parte 2, 5.3; plan de Ajustes, E1).
// Solo mira: corre en los dos anchos.
test.skip(!INICIO_PUESTO_DATOS, 'Sus cuentas no están (la red sola, CAPTURAS_PERMISOS o CAPTURAS_AJUSTES)');

test.describe('Sofi, de un puesto sin clases ni alumnas', () => {
  test.use({ storageState: REDES });

  test('saludo sin frase, sus tres círculos, sin «Te esperan» y los renglones de abajo', async ({ page }) => {
    await visit(page, '/panel');
    await inicioListo(page);
    await expect(page.getByRole('heading', { level: 1, name: /Sofi\.$/ })).toBeVisible();
    const main = page.getByRole('main');
    const hacer = main.getByRole('region', { name: 'Hacer algo' });
    await expect(hacer.getByRole('link')).toHaveText(['Galería', 'Equipo', 'Estudio']);
    await expect(hacer.getByRole('link', { name: 'Galería' })).toHaveAttribute('href', '/panel/galeria');
    await expect(hacer.getByRole('link', { name: 'Equipo' })).toHaveAttribute('href', '/panel/equipo');
    await expect(hacer.getByRole('link', { name: 'Estudio' })).toHaveAttribute('href', '/panel/estudio');
    await expect(main.getByRole('heading', { name: /^Te esperan/ })).toHaveCount(0);
    await expect(main.getByText('Nada te espera')).toHaveCount(0);
    // Su caja sigue montada (con la hoja, en su portal), vacía y sin ocupar lugar.
    await expect(main.locator('[data-te-esperan]')).toBeEmpty();
    // `toBeHidden` también da por oculta una caja vacía de tamaño cero: aquí se mira la regla que de verdad la esconde
    // (`has-[>[data-te-esperan]:empty]:hidden`, dia.tsx), la de su contenedor, con `display: none` calculado.
    await expect(main.locator('[data-te-esperan]').locator('xpath=..')).toHaveCSS('display', 'none');
    await expect(main.getByText('Tu panel enseña lo que tu cuenta deja ver')).toBeVisible();
    await expect(main.getByText('Si te falta algo para tu trabajo, pídeselo a Gerencia.')).toBeVisible();
    // «Hay N cambios por publicar», con el mismo número que la publicación; sin botón.
    const { count } = (await (await page.request.get('/api/publicacion')).json()) as { count: number };
    const renglon = main.getByText(/^Hay \d+ cambios? por publicar$/);
    if (count > 0) {
      await expect(renglon).toHaveText(count === 1 ? 'Hay 1 cambio por publicar' : `Hay ${count} cambios por publicar`);
      await expect(main.getByText('Los publica Gerencia')).toBeVisible();
    } else {
      await expect(renglon).toHaveCount(0);
      await expect(main.getByRole('heading', { name: 'Tu página' })).toHaveCount(0);
    }
    await expect(main.getByRole('button', { name: /Publicar|Revisar/ })).toHaveCount(0);
    // Nada de lo de Gerencia, Recepción o Coach.
    await expect(main.getByRole('heading', { name: /^Para celebrar hoy/ })).toHaveCount(0);
    await revisarAccesibilidad(page);
    await hacer.getByRole('link', { name: 'Galería' }).click();
    await expect(page).toHaveURL(/\/panel\/galeria$/);
  });
});

// Bloque 13, vuelta 2, parte 16 (aprobada el 2026-12-13, salida «ancho»): a 1024 con el menú abierto la columna izquierda
// mide 316 y «Te esperan» baja debajo de «Hacer algo» y «Tu página», a 24 y de orilla a orilla, con las dos de arriba del
// mismo alto; a 1024 con el menú cerrado (la columna izquierda pasa de 400) y a 1280 se queda en su columna, bajo «Hacer
// algo». En el muestrario, con tres cambios de perfil. En computadora, el título de cada renglón en renglones parejos
// (`text-wrap: balance`).
test.describe('Sofi, con «Te esperan» en computadora', () => {
  test.use({ storageState: REDES });
  test('a 1024 con el menú abierto baja a todo lo ancho; a 1024 cerrado y a 1280, en su columna', async ({ page, baseURL }, info) => {
    test.skip(info.project.name !== 'computadora', 'Solo en computadora');
    const main = page.getByRole('main');
    const caja = async (l: Locator) => (await l.boundingBox())!;
    const hacer = main.getByRole('region', { name: 'Hacer algo' });
    const te = main.getByRole('region', { name: /^Te esperan/ });
    const pagina = main.locator('ul').filter({ hasText: 'Tu panel enseña lo que tu cuenta deja ver' });
    for (const [ancho, menu] of [
      [1024, 'abierto'],
      [1024, 'cerrado'],
      [1280, 'abierto'],
    ] as const) {
      await page.context().addCookies([{ name: MENU_COOKIE, value: menu, url: baseURL! }]);
      await page.setViewportSize({ width: ancho, height: 800 });
      await visit(page, '/panel/muestrario/inicio?estado=puesto&te=tres&cam=3');
      await expect(te.getByRole('listitem')).toHaveCount(3);
      const titulo = te.getByRole('listitem').first().locator(':scope > div > p:first-child');
      expect(await titulo.evaluate((p) => getComputedStyle(p).textWrapStyle)).toBe('balance');
      const [h, t, p] = [await caja(hacer), await caja(te), await caja(pagina)];
      expect(Math.abs(t.x - h.x)).toBeLessThan(1);
      if (menu === 'abierto' && ancho === 1024) {
        expect(Math.abs(t.x + t.width - (p.x + p.width))).toBeLessThan(1);
        expect(Math.abs(t.y - (Math.max(h.y + h.height, p.y + p.height) + 24))).toBeLessThan(1);
        expect(Math.abs(h.height - p.height)).toBeLessThan(1);
        // Completa, como a 1280: con su círculo y su renglón de apoyo.
        await expect(te.getByText('Foto y texto nuevos para tu página')).toBeVisible();
      } else {
        expect(Math.abs(t.width - h.width)).toBeLessThan(1);
        expect(Math.abs(t.y - (h.y + h.height + 24))).toBeLessThan(1);
        expect(t.x + t.width).toBeLessThan(p.x);
      }
    }
    // «Esta parte no cargó.» a 1024 con el menú abierto: a todo lo ancho, en un renglón, a 8 del título (tarjeta de 124).
    await page.context().addCookies([{ name: MENU_COOKIE, value: 'abierto', url: baseURL! }]);
    await page.setViewportSize({ width: 1024, height: 768 });
    await visit(page, '/panel/muestrario/inicio?estado=puesto&te=nocargo&cam=3');
    const aviso = te.getByRole('alert');
    await expect(aviso).toHaveText('Esta parte no cargó.');
    const [t, a, l, h] = [await caja(te), await caja(aviso), await caja(te.getByRole('button', { name: 'Intentar de nuevo' })), await caja(te.getByRole('heading', { name: 'Te esperan' }))];
    expect(Math.abs(t.height - 124)).toBeLessThan(1);
    expect(Math.abs(a.y + a.height / 2 - (l.y + l.height / 2))).toBeLessThan(1);
    expect(Math.abs(l.y - (h.y + h.height + 8))).toBeLessThan(1);
    expect(Math.abs(t.x + t.width - (await caja(pagina)).x - (await caja(pagina)).width)).toBeLessThan(1);
  });
});

test.describe('Gerencia no cambia', () => {
  test.use({ storageState: DUENA });
  test('sin Galería, Equipo ni Estudio en «Hacer algo» y sin los renglones de abajo', async ({ page }) => {
    await visit(page, '/panel');
    await inicioListo(page);
    await expect(page.getByRole('main').getByRole('region', { name: 'Hacer algo' }).getByRole('link', { name: 'Galería', exact: true })).toHaveCount(0);
    await expect(page.getByRole('main').getByText('Tu panel enseña lo que tu cuenta deja ver')).toHaveCount(0);
  });
});

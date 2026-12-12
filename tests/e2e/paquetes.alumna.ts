import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, NUNCA, auth2d, esComputadora, letraGrande, palabrasPartidas, revisarAccesibilidad, visit } from './alumna-helpers';

/**
 * Tu paquete: en celular, su sección arriba de la página; en computadora, la columna derecha. La página pinta las dos
 * versiones y esconde una con CSS: `getByRole` no ve la escondida, `getByText` sí (por eso los `filter({ visible: true })`).
 */
const tuPaquete = (page: Page) => (esComputadora(page) ? page.getByRole('complementary', { name: 'Tu paquete' }) : page.getByRole('region', { name: 'Tu paquete' }));

/** El ícono de paquete con dos capas (`Layers2` de lucide, E18); el de tres (`Layers`) lleva `lucide-layers`. */
const DOS_CAPAS = /(^|\s)lucide-layers-2(\s|$)/;

test.describe('Paquetes, con quien ya tomó clase', () => {
  test.use({ storageState: ALUMNA });

  test('su paquete en el boleto, con «Ver movimientos» (sin «Congelar»: vive en Mis clases), y lo que vende el estudio sin comprar', async ({ page }) => {
    await visit(page, '/paquetes');
    const tu = tuPaquete(page);
    await expect(tu.getByText(/^clases? te queda/)).toBeVisible();
    await expect(tu.getByText(/^de 12 · vence \d+ \w+$/)).toBeVisible();
    await expect(tu.getByRole('link', { name: 'Ver movimientos' })).toHaveAttribute('href', '/paquetes?ver=movimientos');
    await expect(tu.getByRole('link', { name: 'Congelar' })).toHaveCount(0);
    // E18: Paquetes, en la barra (celular) o en el menú (computadora), con el ícono de dos capas.
    await expect(page.locator('a[href="/paquetes"]').filter({ visible: true }).filter({ hasText: 'Paquetes' }).first().locator('svg')).toHaveClass(DOS_CAPAS);
    await expect(page.getByText('Bueno saber', { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(page.getByText('Si viajas', { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Comprar/ })).toHaveCount(0);
    await expect(page.getByText('Clase muestra')).toHaveCount(0);
    if (esComputadora(page)) {
      const fichas = page.getByRole('radiogroup', { name: '¿Cuántas clases quieres?' });
      // Abre con el recomendado elegido.
      await expect(fichas.getByRole('radio', { checked: true })).toHaveCount(1);
      await expect(page.getByText('Recomendado').filter({ visible: true })).toBeVisible();
      await fichas.getByRole('radio', { name: '16 clases' }).click();
      await expect(fichas.getByRole('radio', { name: '16 clases' })).toBeChecked();
      await expect(page.getByRole('heading', { name: 'Para venir 2 o 3 veces por semana.' })).toBeVisible();
      await expect(page.getByText('Lo que te sale cada clase')).toBeVisible();
      // E16: los precios de cada renglón en carbón (`.num` de linea.css), no solo el del elegido.
      const precios = page.getByRole('region', { name: 'Lo que te sale cada clase' }).locator('li > span:last-child');
      expect(await precios.count()).toBeGreaterThan(1);
      expect(new Set(await precios.evaluateAll((xs) => xs.map((x) => getComputedStyle(x).color)))).toEqual(new Set(['rgb(44, 44, 44)']));
    } else {
      await expect(page.getByRole('heading', { name: 'Más clases' })).toBeVisible();
      await expect(page.getByText('12 clases', { exact: true }).filter({ visible: true })).toBeVisible();
    }
    await revisarAccesibilidad(page);
  });

  test('«Ver movimientos» abre la lista y se cierra de regreso', async ({ page }) => {
    await visit(page, '/paquetes');
    await tuPaquete(page).getByRole('link', { name: 'Ver movimientos' }).click();
    const hoja = page.getByRole('dialog', { name: /movimientos/ });
    await expect(hoja.getByText('Tus movimientos.')).toBeVisible();
    await expect(hoja.getByText(/^Te quedan \d+ de 12 · vence \d+ \w+$/)).toBeVisible();
    await expect(hoja.getByText('Paquete 12 clases', { exact: true })).toBeVisible();
    // E15: el ícono de cada renglón a 20 px en su caja de 24 (`.cf-i` de mas-comp.css).
    const primera = hoja.getByRole('listitem').first();
    const caja = await primera.locator('span[aria-hidden]').first().boundingBox();
    const icono = await primera.locator('svg').first().boundingBox();
    expect([caja?.width, icono?.width, icono?.height]).toEqual([24, 20, 20]);
    // Sofía trae ocho movimientos sembrados (e2e-prepare.ts): se ven cinco y el alta, la más vieja, queda detrás de
    // «Ver los N movimientos». Al tocarlo, el botón desaparece y el foco pasa al primer renglón nuevo.
    await expect(hoja.getByText('Recibiste tu paquete de 12 clases')).toHaveCount(0);
    await hoja.getByRole('button', { name: /^Ver los \d+ movimientos$/ }).click();
    await expect(hoja.getByRole('listitem').nth(5)).toBeFocused();
    await expect(hoja.getByText('Recibiste tu paquete de 12 clases')).toBeVisible();
    // E18: el renglón del paquete con el ícono de dos capas.
    await expect(hoja.getByRole('listitem').filter({ hasText: 'Recibiste tu paquete de 12 clases' }).locator('svg').first()).toHaveClass(DOS_CAPAS);
    await expect(hoja.getByText('Reservaste una clase').first()).toBeVisible();
    // B8: sin la nota que explicaba la lista.
    await expect(hoja.getByText(/^Aquí sale cada clase/)).toHaveCount(0);
    if (!esComputadora(page)) {
      // `e-hoj-mov-390` de la 4c: la hoja no pasa de 85 % (717 de 844) y la lista rueda por dentro; al bajar, la cabeza
      // (la manija, la etiqueta, el título, la ✕ y el resumen) se queda donde estaba: la manija sigue a la mano para bajar
      // la hoja deslizando (1.1 de la comparación de la tanda 3).
      const alto = page.viewportSize()!.height;
      const h = (await hoja.boundingBox())!;
      expect(h.height).toBeLessThanOrEqual(alto * 0.85 + 0.5);
      expect(h.y + h.height).toBeCloseTo(alto, 0);
      const asa = hoja.locator('div.touch-none > span');
      const resumen = hoja.getByText(/^Te quedan \d+ de 12 · vence \d+ \w+$/);
      const arriba = async () => {
        const top = (await hoja.boundingBox())!.y;
        return Promise.all([asa, hoja.getByText('Tu paquete', { exact: true }), resumen].map(async (l) => Math.round((await l.boundingBox())!.y - top)));
      };
      const antes = await arriba();
      // La manija, a 12 de la orilla de arriba (el aire de la hoja), como en el dibujo.
      expect(antes[0]).toBe(12);
      const lista = hoja.locator('[data-rueda]');
      await lista.evaluate((x) => x.scrollTo(0, x.scrollHeight));
      await expect.poll(() => lista.evaluate((x) => x.scrollTop)).toBeGreaterThan(0);
      // Rueda la lista, no la hoja.
      expect(await hoja.evaluate((x) => x.scrollTop)).toBe(0);
      expect(await arriba()).toEqual(antes);
      await expect(asa).toBeInViewport();
      await expect(hoja.getByRole('button', { name: 'Cerrar' })).toBeInViewport();
      await expect(resumen).toBeInViewport();
      // Lo que rueda se esconde 12 px bajo el resumen (`.ge-hoj-mov .hoja-c`: 12 de aire abajo) y llega hasta la orilla de
      // abajo y a las dos orillas de la hoja (no corta la sombra de las tarjetas).
      const l = (await lista.boundingBox())!;
      const r = (await resumen.boundingBox())!;
      expect(Math.round(l.y - (r.y + r.height))).toBe(12);
      expect([Math.round(l.x - h.x), Math.round(h.x + h.width - l.x - l.width), Math.round(h.y + h.height - l.y - l.height)]).toEqual([0, 0, 0]);
    }
    await revisarAccesibilidad(page);
    await hoja.getByRole('button', { name: 'Cerrar' }).click();
    await expect(page).toHaveURL(/\/paquetes$/);
    await expect(tuPaquete(page).getByRole('link', { name: 'Ver movimientos' })).toBeFocused();
  });

  // B9 (3e): Paquetes abierta desde Mis clases. En celular, la cabecera lleva la flecha que regresa a Mis clases (con LÜMA
  // y la campana); «Ver movimientos» y su cierre conservan de dónde vino. Entrando por la barra, la cabecera de siempre.
  test('desde Mis clases: la flecha que regresa, también después de «Ver movimientos»', async ({ page }) => {
    const flecha = page.getByRole('link', { name: 'Regresar a Mis clases' }).filter({ visible: true });
    await visit(page, '/paquetes');
    await expect(flecha).toHaveCount(0);
    await visit(page, '/paquetes?de=mis-clases');
    if (esComputadora(page)) {
      await expect(flecha).toHaveCount(0);
      return;
    }
    await expect(flecha).toHaveAttribute('href', '/mis-clases');
    await expect(page.locator('[aria-label^="Tus avisos"]').filter({ visible: true })).toHaveCount(1);
    await tuPaquete(page).getByRole('link', { name: 'Ver movimientos' }).click();
    const hoja = page.getByRole('dialog', { name: /movimientos/ });
    await expect(hoja.getByText('Tus movimientos.')).toBeVisible();
    await hoja.getByRole('button', { name: 'Cerrar' }).click();
    await expect(page).toHaveURL(/\/paquetes\?de=mis-clases$/);
    await expect(flecha).toHaveAttribute('href', '/mis-clases');
    await flecha.click();
    await expect(page).toHaveURL(/\/mis-clases$/);
  });
});

// `congela-revision` (scripts/e2e-prepare.ts) reservó una clase y la canceló a tiempo: «Sáb 21 nov, 1:37 PM · regresó a tu
// paquete» es el renglón más largo de la lista.
test.describe('«Ver movimientos», con una clase que regresó', () => {
  test.use({ storageState: auth2d('congela-revision') });

  test('«regresó a tu paquete» baja entero; con la letra al 150 % se parte por palabras, nunca a media palabra', async ({ page }) => {
    for (const width of esComputadora(page) ? [1440, 1024] : [390, 360, 768]) {
      await page.setViewportSize({ width, height: 900 });
      await visit(page, '/paquetes?ver=movimientos');
      const hoja = page.getByRole('dialog', { name: /movimientos/ });
      const regreso = hoja.getByText(/regresó\sa\stu\spaquete$/).last();
      await expect(regreso).toBeVisible();
      const renglones = await regreso.evaluate((s) => {
        const textos = document.createTreeWalker(s, NodeFilter.SHOW_TEXT);
        while (!textos.nextNode()!.textContent!.includes('regresó'));
        const n = textos.currentNode as Text;
        const r = document.createRange();
        r.setStart(n, n.data.indexOf('regresó'));
        r.setEnd(n, n.data.length);
        return new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size;
      });
      expect(renglones, `a ${width}`).toBe(1);
      await letraGrande(page);
      expect(await palabrasPartidas(hoja), `a ${width}, al 150 %`).toEqual([]);
      // Nada se sale de la hoja.
      expect(await hoja.evaluate((h) => h.scrollWidth - h.clientWidth)).toBeLessThanOrEqual(0);
    }
  });
});

test.describe('Paquetes, con quien nunca ha tenido paquete', () => {
  test.use({ storageState: NUNCA });

  test('«Aún sin paquete», sin pie, y sale la clase muestra', async ({ page }) => {
    await visit(page, '/paquetes');
    const tu = tuPaquete(page);
    await expect(tu.getByText('Aún sin paquete')).toBeVisible();
    await expect(tu.getByText('Elige el tuyo')).toBeVisible();
    await expect(tu.getByRole('link', { name: 'Ver movimientos' })).toHaveCount(0);
    if (esComputadora(page)) await expect(page.getByRole('radio', { name: 'Clase muestra' })).toBeVisible();
    else {
      await expect(page.getByRole('heading', { name: 'Elige tu paquete' })).toBeVisible();
      await expect(page.getByText('Clase muestra', { exact: true }).filter({ visible: true })).toBeVisible();
    }
    await revisarAccesibilidad(page);
  });
});

/** Un día del calendario de Congelar que se ve, por cómo empieza su nombre (como en congelar.alumna.ts). */
const dia = (page: Page, nombre: string) => page.getByRole('button', { name: new RegExp(`^${nombre}(,|$)`) }).filter({ visible: true });

// B2 (D-63, quita el renglón aparte de E5): con dos que corren a la vez y una solicitud de congelar en uno, su renglón
// dice «en revisión» en el lugar de «vencen el…», con el copo. `congela-dos` (solo mira, en
// e2e-prepare.ts) trae el de 12 arriba y el de 8 abajo, sin pausa: la prueba pide la del de 8 y al final la retira.
test.describe('Paquetes, con dos que corren a la vez y una solicitud en uno', () => {
  test.use({ storageState: auth2d('congela-dos') });

  test('el renglón de ese paquete dice «en revisión», con el copo, y no hay otro renglón aparte (B2)', async ({ page }) => {
    const d: { desde: string; hasta: string } = JSON.parse(readFileSync('tests/e2e/fixtures/datos-2d.json', 'utf8')).congelar;
    await visit(page, '/mis-clases');
    const href = await page.getByRole('link', { name: /^Congelar( tu paquete)?$/ }).filter({ visible: true }).nth(1).getAttribute('href');
    expect(href).toMatch(/^\/congelar\?paquete=/);
    await visit(page, href!);
    await expect(page.getByText(/^Te quedan 8 clases · vence el /).filter({ visible: true })).toBeVisible();
    await page.getByRole('radio', { name: 'Viaje' }).check({ force: true });
    await dia(page, d.desde).click();
    await dia(page, d.hasta).click();
    // El `try` abre antes de mandarla: si algo falla después del clic, el `finally` la retira igual.
    try {
      await page.getByRole('button', { name: 'Enviar solicitud' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Solicitud enviada.' })).toBeVisible();
      await visit(page, '/paquetes');
      const tu = tuPaquete(page);
      await expect(tu.getByText(/^en 2 paquetes$/)).toBeVisible();
      await expect(tu.locator('[data-estado]')).toHaveCount(0);
      const [doce, ocho] = [tu.getByRole('listitem').filter({ hasText: '12 de 12 clases' }), tu.getByRole('listitem').filter({ hasText: '8 de 8 clases' })];
      await expect(ocho.getByRole('img', { name: 'Solicitud para congelar' })).toBeVisible();
      await expect(ocho).toContainText('en revisión');
      await expect(ocho).not.toContainText('vencen');
      await expect(doce).toContainText(/vencen el \d+ [a-z]{3}$/);
      await expect(doce.getByRole('img')).toHaveCount(0);
      await revisarAccesibilidad(page);
      // En Mis clases: «En revisión» donde iba «Vence el…», sin el texto largo; en celular, las dos ligas en un renglón, al
      // centro y con 28 px entre ellas (D-63).
      await visit(page, '/mis-clases');
      await expect(page.getByText('En revisión', { exact: true }).filter({ visible: true })).toHaveCount(1);
      await expect(page.getByText(/^Pediste congelar/)).toHaveCount(0);
      const ver = page.getByRole('link', { name: 'Ver mi solicitud' }).filter({ visible: true });
      const quitar = page.getByRole('button', { name: 'Retirar solicitud' }).filter({ visible: true });
      const [v, q] = [(await ver.boundingBox())!, (await quitar.boundingBox())!];
      expect(Math.abs(v.y + v.height / 2 - (q.y + q.height / 2))).toBeLessThanOrEqual(1);
      if (!esComputadora(page)) {
        expect(Math.round(q.x - (v.x + v.width))).toBe(28);
        const tarjeta = (await page.getByRole('region', { name: 'Tu paquete' }).filter({ has: ver }).boundingBox())!;
        expect(Math.abs(v.x - tarjeta.x - (tarjeta.x + tarjeta.width - q.x - q.width))).toBeLessThanOrEqual(1);
      }
      await revisarAccesibilidad(page);
    } finally {
      // La cuenta queda como estaba: si la solicitud llegó a guardarse, se retira.
      await visit(page, href!);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const retirar = page.getByRole('button', { name: 'Retirar solicitud' });
      if (await retirar.isVisible()) {
        await retirar.click();
        await expect(page.getByRole('heading', { level: 1, name: 'Congela tu paquete' })).toBeVisible();
      }
    }
  });
});

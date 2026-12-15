import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import { CLASES_E2E, COACH_CLASES, DUENA, RECEPCION, datosClases, enClases, revisarAccesibilidad, visit } from './helpers';

// Reservar por una alumna desde una clase (plan de Hoy y Clases, B9). La hoja es la de A8; aquí se prueba que Clases la abre
// con su clase y sus permisos, y cómo queda la lista. Lo que sí reserva usa su propio sábado y sus propias alumnas
// (`reservarGasta`); lo demás no cambia nada.
const TITULO = 'Reservar por una alumna';
const G = CLASES_E2E.alumnas.gastan;
const vista = (page: Page) => page.locator('[data-vista="clase"]');
const boton = (page: Page) => vista(page).getByRole('button', { name: TITULO });
const renglon = (page: Page, nombre: string) => vista(page).getByRole('listitem').filter({ hasText: `${nombre} C.` });
const aviso = (page: Page, texto: string | RegExp) => page.locator('[data-sonner-toast]').filter({ hasText: texto });

async function abrirReservar(page: Page, clase: { dia: string; id: string }) {
  await visit(page, enClases({ dia: clase.dia, clase: clase.id }));
  return abrirHoja(page);
}
async function abrirHoja(page: Page) {
  await boton(page).click();
  const h = page.getByRole('dialog', { name: TITULO });
  await expect(h.getByRole('searchbox', { name: '¿Para quién?' })).toBeFocused();
  return h;
}
/** La hora de la clase, en el boleto de la hoja. */
const boleto = (h: Locator, clase: { etiqueta: string }) => h.getByRole('heading', { name: new RegExp(`^${clase.etiqueta}`) });
async function elegirAlumna(h: Locator, nombre: string) {
  await h.getByRole('searchbox', { name: '¿Para quién?' }).fill(nombre);
  await h.getByRole('button', { name: new RegExp(`^${nombre} Clases`) }).click();
}
/** Elige el primer lugar libre (el radio cubre todo su lugar) y devuelve su número. */
async function elegirLugar(h: Locator, nombre: string) {
  await h.getByRole('radio', { name: /, libre$/ }).first().click();
  await expect(h.getByRole('radio', { name: new RegExp(`, para ${nombre}$`) })).toBeChecked();
  return Number((await h.getByRole('button', { name: /^Reservar en el lugar \d+$/ }).textContent())!.match(/\d+/)![0]);
}
const reservar = (h: Locator, lugar: number) => h.getByRole('button', { name: `Reservar en el lugar ${lugar}`, exact: true }).click();

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });

  test('abre con la clase, busca a la alumna y, al cerrarla, el foco regresa a su botón', async ({ page }) => {
    const { libre } = datosClases().reservar;
    const h = await abrirReservar(page, libre);
    await expect(boleto(h, libre)).toBeVisible();
    // Cuántas clases le quedan, en la lista y ya elegida; junto al botón, cuántas le quedarán.
    await h.getByRole('searchbox', { name: '¿Para quién?' }).fill('Rosa');
    const enLista = h.getByRole('button', { name: /^Rosa Clases/ });
    await expect(enLista).toContainText(/ · le quedan \d+$/);
    const quedan = Number((await enLista.textContent())!.match(/le quedan (\d+)$/)![1]);
    await enLista.click();
    await expect(h.getByText(new RegExp(` · le quedan ${quedan}$`))).toBeVisible();
    await expect(h.getByText(`Usa 1 clase de su paquete; ${quedan === 2 ? 'le quedará 1' : `le quedarán ${quedan - 1}`}.`)).toBeVisible();
    await expect(h.getByRole('radio', { name: /, libre$/ }).first()).toBeVisible();
    // En celular, un renglón de apoyo (regla del 2026-12-11): con «Usa 1 clase…», el aviso solo en computadora.
    const aviso = h.getByText('Le avisamos a Rosa en su app y por correo.');
    if ((page.viewportSize()?.width ?? 0) < 1024) await expect(aviso).toBeHidden();
    else await expect(aviso).toBeVisible();
    await expect(h.getByRole('button', { name: 'Elige un lugar' })).toBeDisabled();
    await revisarAccesibilidad(page);
    await page.keyboard.press('Escape');
    await expect(h).toBeHidden();
    await expect(boton(page)).toBeFocused();
    // Al volver a abrirla empieza de nuevo.
    await expect((await abrirHoja(page)).getByRole('searchbox', { name: '¿Para quién?' })).toHaveValue('');
  });

  test('una clase llena lo dice, y «Ver las clases de este día» deja elegir otra', async ({ page }) => {
    const { libre, llena } = datosClases().reservar;
    const h = await abrirReservar(page, llena);
    await elegirAlumna(h, 'Rosa');
    await expect(h.getByRole('heading', { name: 'Esta clase ya está llena' })).toBeVisible();
    await h.getByRole('button', { name: 'Ver las clases de este día' }).click();
    const lista = page.getByRole('dialog', { name: '¿A qué clase?' });
    await expect(lista.getByRole('listitem').filter({ hasText: llena.etiqueta })).toContainText('Llena');
    await lista.getByRole('listitem').filter({ hasText: libre.etiqueta }).getByRole('button').click();
    await expect(boleto(h, libre)).toBeVisible();
    await expect(h.getByRole('radio', { name: /, libre$/ }).first()).toBeVisible();
  });

  test('sin clases en su paquete: lo dice el título y no se reserva', async ({ page }) => {
    const { libre } = datosClases().reservar;
    const h = await abrirReservar(page, libre);
    await elegirAlumna(h, 'Nadia');
    await reservar(h, await elegirLugar(h, 'Nadia'));
    await expect(h.getByRole('heading', { name: 'Sin clases para este día' })).toBeVisible();
    await expect(h.getByText('necesita un paquete')).toHaveCount(0);
    // Sin «Elegir a otra alumna» (crítica 1, 2026-12-15): se sale con la ✕ (D-69).
    await expect(h.getByRole('button', { name: 'Elegir a otra alumna' })).toHaveCount(0);
    await h.getByRole('button', { name: 'Cerrar' }).click();
    await expect(h).toBeHidden();
    await expect(renglon(page, 'Gina')).toBeVisible();
    await expect(renglon(page, 'Nadia')).toHaveCount(0);
  });

  test('la primera reserva de una clase: «Listo», la lista ya la trae y el foco queda en el botón', async ({ page }, info) => {
    const cual = info.project.name === 'telefono' ? 'telefono' : 'computadora';
    const clase = datosClases().reservarGasta.primera[cual];
    const nombre = G[cual];
    await visit(page, enClases({ dia: clase.dia, clase: clase.id }));
    await expect(vista(page).getByText('Nadie ha reservado esta clase.')).toBeVisible();
    const h = await abrirHoja(page);
    await elegirAlumna(h, nombre);
    const lugar = await elegirLugar(h, nombre);
    // Con la respuesta detenida, la hoja sigue a la vista; y cuando se va, la lista de atrás ya trae su renglón.
    await page.evaluate((quien) => {
      const w = window as typeof window & { __alIrse?: boolean };
      new MutationObserver((_, o) => {
        if (!document.querySelector('[role="dialog"][data-closed]')) return;
        w.__alIrse = [...document.querySelectorAll('[data-vista="clase"] li')].some((li) => li.textContent?.includes(quien));
        o.disconnect();
      }).observe(document.body, { subtree: true, childList: true, attributes: true });
    }, `${nombre} C.`);
    let soltar = () => {};
    const detenida = new Promise<void>((listo) => (soltar = listo));
    await page.route('**/panel/clases**', async (r) => {
      if (r.request().method() !== 'POST') return r.fallback();
      const response = await r.fetch();
      await detenida;
      return r.fulfill({ response });
    });
    await reservar(h, lugar);
    await expect(h.getByRole('button', { name: 'Reservando…' })).toBeVisible();
    await expect(aviso(page, /^Listo\. /)).toHaveCount(0);
    soltar();
    await expect(aviso(page, `Listo. ${nombre} quedó en el lugar ${lugar} de las ${clase.etiqueta}.`)).toBeVisible();
    await expect(h).toBeHidden();
    expect(await page.evaluate(() => (window as typeof window & { __alIrse?: boolean }).__alIrse)).toBe(true);
    // Sin recargar: la lista, la cuenta de arriba y, en computadora, la tarjeta del día.
    await expect(renglon(page, nombre)).toContainText(`Lugar ${lugar}`);
    await expect(vista(page).getByText('Nadie ha reservado esta clase.')).toHaveCount(0);
    await expect(vista(page).locator('header')).toContainText('1 de 5 lugares');
    if (cual === 'computadora') {
      const tarjeta = page.locator(`[data-vista="dia"] a[href$="clase=${clase.id}"]`);
      await expect(tarjeta.locator('[role="img"]').filter({ visible: true })).toHaveAttribute('aria-label', /: 1 de 5 lugares ocupados$/);
    }
    // El botón que abrió la hoja se fue con «Nadie ha reservado…»: el foco va al de la lista.
    await expect(boton(page)).toBeFocused();
  });

  test('si alguien toma el lugar mientras tanto: lo dice, se elige otro y queda', async ({ page, context }, info) => {
    test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.');
    const clase = datosClases().reservarGasta.ganado;
    const [una, otra] = G.ganado;
    const h = await abrirReservar(page, clase);
    await elegirAlumna(h, una);
    // Las dos pestañas leen lo mismo: el primer lugar libre es el mismo en las dos.
    const lugar = await elegirLugar(h, una);
    const page2 = await context.newPage();
    const h2 = await abrirReservar(page2, clase);
    await elegirAlumna(h2, otra);
    expect(await elegirLugar(h2, otra)).toBe(lugar);
    await reservar(h2, lugar);
    await expect(aviso(page2, `Listo. ${otra} quedó en el lugar ${lugar} de las ${clase.etiqueta}.`)).toBeVisible();
    await page2.close();

    await reservar(h, lugar);
    await expect(h.getByRole('alert')).toHaveText(`Alguien acaba de tomar el lugar ${lugar}. Elige otro.`);
    await expect(h.getByRole('radio', { name: `Lugar ${lugar}, de ${otra}` })).toBeDisabled();
    await expect(h.getByRole('button', { name: 'Elige un lugar' })).toBeDisabled();
    await expect(h.getByRole('group', { name: '¿En qué lugar?' })).toBeFocused();
    const nuevo = await elegirLugar(h, una);
    expect(nuevo).not.toBe(lugar);
    await reservar(h, nuevo);
    await expect(aviso(page, `Listo. ${una} quedó en el lugar ${nuevo} de las ${clase.etiqueta}.`)).toBeVisible();
    await expect(h).toBeHidden();
    await expect(renglon(page, una)).toContainText(`Lugar ${nuevo}`);
    await expect(renglon(page, otra)).toContainText(`Lugar ${lugar}`);
  });

  test('si se guardó y se cortó la respuesta: al cerrar la lista ya la trae, y al volver a tocar no reserva dos veces', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.');
    const clase = datosClases().reservarGasta.corte;
    const [sinVolver, cierra, repite] = G.corte;
    const SIN_RED = 'No se pudo reservar. Revisa tu internet y vuelve a intentar.';
    /** Lo siguiente que se guarde llega al servidor y se queda sin respuesta. */
    const cortada = async (h: Locator, lugar: number) => {
      // Solo la reserva (la única que manda el lugar): tras el corte la hoja vuelve a pedir cuántas clases le quedan, y esa
      // lectura, también un POST, quedaba a medias en este mismo manejador al quitarlo.
      let cortadas = 0;
      const cortar = async (r: Route) => {
        if (r.request().method() !== 'POST' || !(r.request().postData() ?? '').includes('"reformerId"')) return r.fallback();
        await r.fetch();
        await r.abort('connectionreset');
        cortadas++;
      };
      await page.route('**/panel/clases**', cortar);
      await reservar(h, lugar);
      await expect(h.getByRole('alert')).toHaveText(SIN_RED);
      await expect.poll(() => cortadas).toBe(1);
      await page.unroute('**/panel/clases**', cortar);
    };

    // Cierra con el internet aún caído: no se arriesga la pantalla, y al volver la red la lista se pone al día sola.
    const h = await abrirReservar(page, clase);
    await elegirAlumna(h, sinVolver);
    const primero = await elegirLugar(h, sinVolver);
    await cortada(h, primero);
    await page.route('**/*', (r) => r.abort());
    const sinRespuesta = page.waitForEvent('requestfailed', (r) => r.url().endsWith('/api/salud'));
    await page.keyboard.press('Escape');
    await expect(h).toBeHidden();
    await sinRespuesta;
    await expect(boton(page)).toBeFocused();
    await expect(vista(page).getByText('Nadie ha reservado esta clase.')).toBeVisible();
    await page.unroute('**/*');
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(renglon(page, sinVolver)).toContainText(`Lugar ${primero}`);
    // El botón con el foco se fue con «Nadie ha reservado…»: pasa al de la lista.
    await expect(boton(page)).toBeFocused();

    // Cierra ya con red, sin volver a intentar.
    await abrirHoja(page);
    await elegirAlumna(h, cierra);
    const suyo = await elegirLugar(h, cierra);
    await cortada(h, suyo);
    await page.keyboard.press('Escape');
    await expect(h).toBeHidden();
    await expect(renglon(page, cierra)).toContainText(`Lugar ${suyo}`);

    // Vuelve a tocar: es la misma reserva, no otra.
    await abrirHoja(page);
    await elegirAlumna(h, repite);
    const lugar = await elegirLugar(h, repite);
    await cortada(h, lugar);
    await reservar(h, lugar);
    await expect(aviso(page, `Listo. ${repite} quedó en el lugar ${lugar} de las ${clase.etiqueta}.`)).toBeVisible();
    await expect(h).toBeHidden();
    await expect(renglon(page, repite)).toHaveCount(1);
    await expect(vista(page).getByRole('listitem')).toHaveCount(3);
  });
});

test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });
  test('también reserva por una alumna', async ({ page }) => {
    const h = await abrirReservar(page, datosClases().reservar.libre);
    await elegirAlumna(h, 'Rosa');
    await expect(h.getByRole('radio', { name: /, libre$/ }).first()).toBeVisible();
  });
});

test.describe('Coach de Clases', () => {
  test.use({ storageState: COACH_CLASES });
  test('sin el permiso no sale, ni en una clase suya que aún no empieza', async ({ page }) => {
    const { listaCerrada } = datosClases();
    await visit(page, enClases({ dia: listaCerrada.dia, clase: listaCerrada.id }));
    await expect(renglon(page, 'Tania')).toBeVisible();
    await expect(boton(page)).toHaveCount(0);
  });
});

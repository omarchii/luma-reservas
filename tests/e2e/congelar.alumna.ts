import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { ANCHOS, NUNCA, aireDelError, auth2d, avisoArriba, datos17, esComputadora, letraGrande, migasComoElDibujo, palabrasPartidas, revisarAccesibilidad, visit } from './alumna-helpers';

// Congela tu paquete (2d, tarea 16). `congela-cel` y `congela-compu` (scripts/e2e-prepare.ts): paquete de 8 y una clase el
// día `desde`. Piden la pausa, la mandan y la retiran: al terminar quedan como empezaron. `congela-pausa` (los dos anchos,
// solo mira) está en pausa desde hoy. Las fechas en palabras salen de tests/e2e/fixtures/datos-2d.json.

type Datos = { desde: string; hasta: string; tope: string };
const datos = (): Datos => JSON.parse(readFileSync('tests/e2e/fixtures/datos-2d.json', 'utf8')).congelar;

/** Un día del calendario que se ve (el de celular o el de computadora), por cómo empieza su nombre: «miércoles 2 de diciembre». */
const dia = (page: Page, nombre: string) => page.getByRole('button', { name: new RegExp(`^${nombre}(,|$)`) }).filter({ visible: true });
const enviar = (page: Page) => page.getByRole('button', { name: 'Enviar solicitud' });

/**
 * Cuántas regiones vivas que se ven (alert, status o aria-live) dicen el texto: el lector lo lee una vez por cada una. Una
 * escondida (`display: none`) no cuenta: su `innerText` daría todo su texto.
 */
const vivosCon = (page: Page, texto: string) =>
  page.evaluate(
    (t) => [...document.querySelectorAll<HTMLElement>('[role=alert],[role=status],[aria-live]:not([aria-live=off])')].filter((e) => e.getClientRects().length > 0 && e.innerText.includes(t)).length,
    texto,
  );

/** El resumen vivo de «Tu solicitud» (`aria-live`, con «Desde el…» o «N días») está pintado: no escondido. */
const resumenVivoSeVe = (page: Page) =>
  page.evaluate(() => {
    const vivo = [...document.querySelectorAll<HTMLElement>('[aria-live=polite]')].find((e) => /Ahora toca el último día|Tu paquete vencería/.test(e.textContent ?? ''));
    return !!vivo && vivo.getClientRects().length > 0;
  });

/** Computadora: «Mis clases · Congelar» con la liga de 14 en 500 y el «·» en la línea del resto, como las migas de las hijas de Cuenta (`b-con-1280`). */
const migaDeCongelar = (page: Page) => migasComoElDibujo(page, 'Mis clases');

/** La caja en la página, no en la ventana (`boundingBox`): no cambia si hubo que bajar para tocar algo. */
async function enPagina(page: Page, l: Locator) {
  const caja = await l.boundingBox();
  const { x, y } = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
  return caja && { ...caja, x: caja.x + x, y: caja.y + y };
}

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Congelar (${ancho})`, () => {
    test.use({ storageState: auth2d(`congela-${ancho}`) });
    const suAncho = (nombre: string) => test.skip(nombre !== proyecto, 'Su cuenta es del otro ancho');

    test('el botón dice qué falta, el tope sacude y sale el aviso', async ({ page }, info) => {
      suAncho(info.project.name);
      const d = datos();
      await visit(page, '/congelar');
      await expect(page.getByRole('heading', { level: 1, name: 'Congela tu paquete' })).toBeVisible();
      // La campana, una sola a la vista con el formulario (la de celular en la cabecera; la de computadora sola, arriba a la derecha).
      await expect(page.locator('[aria-label^="Tus avisos"]').filter({ visible: true })).toHaveCount(1);
      await expect(page.getByText(/^Te quedan 7 clases · vence el /).filter({ visible: true })).toBeVisible();
      await expect(enviar(page)).toBeDisabled();
      await expect(page.getByText('Elige un motivo', { exact: true })).toBeVisible();
      await page.getByRole('radio', { name: 'Viaje' }).check({ force: true });
      await expect(page.getByText('Elige las fechas', { exact: true })).toBeVisible();

      await dia(page, d.desde).click();
      await expect(dia(page, d.desde)).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByText('Elige el último día', { exact: true })).toBeVisible();
      await expect(page.getByText(`Desde el ${d.desde}. Ahora toca el último día.`).filter({ visible: true })).toBeVisible();
      // Un día después del tope: se ve apagado, no cambia nada y sale el aviso.
      await expect(dia(page, d.tope)).toHaveAccessibleName(/, no se puede$/);
      // `aria-disabled`: Playwright no lo toca sin `force` (la alumna sí puede: sacude y sale el aviso).
      await dia(page, d.tope).click({ force: true });
      const aviso = page.getByRole('alert').filter({ hasText: /^Una pausa dura 15 días como máximo\. Puedes elegir hasta el / });
      await expect(aviso).toBeVisible();
      // A8 del C8: el lector lo dice una vez (antes, un `alert` dentro del resumen vivo lo decía dos veces).
      expect(await vivosCon(page, 'Una pausa dura 15 días como máximo')).toBe(1);
      // M1 de la revisión: con el aviso a la vista, el resumen vivo sigue en la página (no `display: none`), así que al
      // elegir un día válido el lector sí dice el resultado.
      expect(await resumenVivoSeVe(page)).toBe(true);
      await expect(dia(page, d.tope)).toHaveAttribute('aria-pressed', 'false');

      await dia(page, d.hasta).click();
      await expect(aviso).toHaveCount(0);
      expect(await resumenVivoSeVe(page)).toBe(true);
      expect(await vivosCon(page, 'días')).toBe(1);
      await expect(enviar(page)).toBeEnabled();
      await expect(page.getByText('días', { exact: true }).filter({ visible: true })).toBeVisible();
      await expect(page.getByText(/regresa a tu paquete\.$/).filter({ visible: true })).toBeVisible();
      await expect(page.getByText('El equipo la revisa y te avisamos')).toBeVisible();

      // «Otro» pide el motivo en palabras.
      await page.getByRole('radio', { name: 'Otro' }).check({ force: true });
      await expect(enviar(page)).toBeDisabled();
      await expect(page.getByText('Cuéntanos el motivo', { exact: true })).toBeVisible();
      await page.getByLabel('Cuéntanos en pocas palabras').fill('Un viaje de trabajo.');
      await expect(page.getByText('20 / 140')).toBeVisible();
      await expect(enviar(page)).toBeEnabled();
      await revisarAccesibilidad(page);

      await page.getByRole('button', { name: 'Borrar' }).click();
      await expect(page.getByText('Elige las fechas', { exact: true })).toBeVisible();
    });

    // A7 del C8: el calendario es una rejilla (ARIA APG): un solo Tab la cruza y las flechas van de día en día.
    test('el calendario: un solo Tab y flechas entre días', async ({ page }, info) => {
      suAncho(info.project.name);
      await visit(page, '/congelar');
      const rejillas = page.getByRole('grid').filter({ visible: true });
      await expect(rejillas.first()).toBeVisible();
      // Un solo día entra con Tab: hoy, si aún no elige.
      const conTab = page.locator('[role=grid] button[tabindex="0"]').filter({ visible: true });
      await expect(conTab).toHaveCount(1);
      await expect(conTab).toHaveAccessibleName(/, hoy(,|$)/);
      await conTab.focus();
      const enFoco = () => page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.dia ?? null);
      const hoy = (await enFoco())!;
      const mas = (n: number) => new Date(Date.parse(`${hoy}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
      await page.keyboard.press('ArrowRight');
      expect(await enFoco()).toBe(mas(1));
      await page.keyboard.press('ArrowDown');
      expect(await enFoco()).toBe(mas(8));
      await page.keyboard.press('ArrowUp');
      await page.keyboard.press('ArrowLeft');
      expect(await enFoco()).toBe(hoy);
      // Los días que pasaron no se pueden elegir: la flecha no se mueve.
      await page.keyboard.press('ArrowLeft');
      expect(await enFoco()).toBe(hoy);
      // m2 de la revisión: con Alt, Ctrl o Cmd la tecla es del navegador (Alt+← es atrás): la rejilla no la toma.
      await page.evaluate(() => {
        const w = window as unknown as { tomadas: string[] };
        w.tomadas = [];
        window.addEventListener('keydown', (e) => e.defaultPrevented && w.tomadas.push(e.key));
      });
      for (const t of ['Alt+ArrowRight', 'Control+End', 'Meta+ArrowDown']) await page.keyboard.press(t);
      expect(await page.evaluate(() => (window as unknown as { tomadas: string[] }).tomadas)).toEqual([]);
      expect(await enFoco()).toBe(hoy);
      // Sin ellas, sí (y no se va la página).
      await page.keyboard.press('ArrowRight');
      expect(await page.evaluate(() => (window as unknown as { tomadas: string[] }).tomadas)).toEqual(['ArrowRight']);
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('ArrowRight');
      // El que tiene el foco es el único que entra con Tab; Tab sale de la rejilla y Shift+Tab regresa a él.
      await expect(conTab).toHaveCount(1);
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => !!document.activeElement?.closest('[role=grid]'))).toBe(false);
      await page.keyboard.press('Shift+Tab');
      expect(await enFoco()).toBe(mas(1));
      // Enter lo elige, como un toque.
      await page.keyboard.press('Enter');
      await expect(page.locator(`[role=grid] button[data-dia="${mas(1)}"]`).filter({ visible: true })).toHaveAttribute('aria-pressed', 'true');
      await revisarAccesibilidad(page);
    });

    // D1 de la comparación del 2e-avisos: en celular la campana cambia de página. Al volver con la ✕, lo elegido sigue; al
    // mandarla, se olvida. Deja la cuenta como estaba (retira la solicitud).
    test('celular: tocar la campana a medio formulario y volver con la ✕ deja lo elegido', async ({ page }, info) => {
      suAncho(info.project.name);
      test.skip(ancho !== 'cel', 'En computadora la bandeja se abre encima, sin salir de la página');
      const d = datos();
      await visit(page, '/congelar');
      await page.getByRole('radio', { name: 'Otro' }).check({ force: true });
      await page.getByLabel('Cuéntanos en pocas palabras').fill('Un viaje de trabajo.');
      await dia(page, d.desde).click();
      await dia(page, d.hasta).click();
      await expect(enviar(page)).toBeEnabled();

      await page.getByRole('link', { name: /^Tus avisos/ }).click();
      await expect(page).toHaveURL(/\/avisos$/);
      await page.getByRole('button', { name: 'Cerrar tus avisos' }).click();
      await expect(page).toHaveURL(/\/congelar$/);
      await expect(page.getByRole('heading', { level: 1, name: 'Congela tu paquete' })).toBeVisible();
      await expect(page.getByRole('radio', { name: 'Otro' })).toBeChecked();
      await expect(page.getByLabel('Cuéntanos en pocas palabras')).toHaveValue('Un viaje de trabajo.');
      await expect(dia(page, d.desde)).toHaveAttribute('aria-pressed', 'true');
      await expect(dia(page, d.hasta)).toHaveAttribute('aria-pressed', 'true');
      await expect(enviar(page)).toBeEnabled();

      // Al recargar empieza vacío (como el servidor) y lo guardado se olvida: lo que se recuerda es lo que se ve.
      await page.reload();
      await expect(page.getByRole('heading', { level: 1, name: 'Congela tu paquete' })).toBeVisible();
      await expect(page.getByText('Elige un motivo', { exact: true })).toBeVisible();
      await expect.poll(() => page.evaluate(() => sessionStorage.getItem('luma-pausa-borrador'))).toBeNull();

      // Mandada, ya no hay nada que recordar: al retirarla, el formulario vuelve vacío.
      await page.getByRole('radio', { name: 'Viaje' }).check({ force: true });
      await dia(page, d.desde).click();
      await dia(page, d.hasta).click();
      await expect.poll(() => page.evaluate(() => sessionStorage.getItem('luma-pausa-borrador'))).not.toBeNull();
      await enviar(page).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Solicitud enviada.' })).toBeVisible();
      await visit(page, '/congelar');
      await page.getByRole('button', { name: 'Retirar solicitud' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Congela tu paquete' })).toBeVisible();
      await expect(page.getByRole('radio', { name: 'Viaje' })).not.toBeChecked();
      await expect(page.getByText('Elige un motivo', { exact: true })).toBeVisible();
      expect(await page.evaluate(() => sessionStorage.getItem('luma-pausa-borrador'))).toBeNull();
    });

    // Decidido por el usuario el 2026-12-05 (D2 de la comparación de Fable): en celular, sin la barra de abajo; el resumen
    // y «Enviar solicitud» van fijos abajo, a la vista sin bajar, y el resumen cambia mientras elige (`.pie.pv-fijo`).
    test('celular: sin la barra de abajo, el resumen y «Enviar solicitud» fijos abajo y a la vista sin bajar', async ({ page }, info) => {
      suAncho(info.project.name);
      test.skip(esComputadora(page), 'Solo en celular: en computadora el resumen va a la derecha');
      const d = datos();
      await visit(page, '/congelar');
      await expect(page.getByRole('navigation', { name: 'Secciones' })).toHaveCount(0);
      const alto = page.viewportSize()!.height;
      await expect(enviar(page)).toBeInViewport({ ratio: 1 });
      await expect(page.getByText('Elige el primer día de tu pausa.')).toBeInViewport({ ratio: 1 });
      // El pie llega hasta abajo de la pantalla (sin el aire de la barra): 20 px bajo el renglón del botón.
      const pie = page.locator('[data-pie-fijo]');
      expect(Math.round((await pie.boundingBox())!.y + (await pie.boundingBox())!.height)).toBe(alto);
      await page.getByRole('radio', { name: 'Viaje' }).check({ force: true });
      await dia(page, d.desde).click();
      await expect(page.getByText(`Desde el ${d.desde}. Ahora toca el último día.`).filter({ visible: true })).toBeInViewport({ ratio: 1 });
      await dia(page, d.hasta).click();
      await expect(enviar(page)).toBeEnabled();
      await expect(enviar(page)).toBeInViewport({ ratio: 1 });
      await expect(page.getByText('días', { exact: true }).filter({ visible: true })).toBeInViewport({ ratio: 1 });
      // Hasta abajo de la página sigue pegado a la orilla, sin hueco debajo.
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      expect(Math.round((await pie.boundingBox())!.y + (await pie.boundingBox())!.height)).toBe(alto);
    });

    test('sin internet: el aviso a 16 px del botón (H15)', async ({ page, context }, info) => {
      suAncho(info.project.name);
      const d = datos();
      await visit(page, '/congelar');
      await page.getByRole('radio', { name: 'Viaje' }).check({ force: true });
      await dia(page, d.desde).click();
      await dia(page, d.hasta).click();
      await context.setOffline(true);
      try {
        await enviar(page).click();
        const error = page.getByRole('alert').filter({ hasText: 'Parece que no hay internet. Revisa tu conexión y vuelve a intentar.' });
        await expect(error).toBeVisible();
        expect((await aireDelError(error)).arriba).toBe(16);
      } finally {
        await context.setOffline(false);
      }
    });

    // B4 (3e): desde 1440 el formulario (920 px como máximo) y su título van al centro de la página; a 1280, a la izquierda.
    test('a 1440 el formulario va al centro; a 1280, a la izquierda', async ({ page }, info) => {
      suAncho(info.project.name);
      test.skip(!esComputadora(page), 'Solo en computadora');
      for (const width of [1440, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        await visit(page, '/congelar');
        const m = await page.getByRole('heading', { level: 1, name: 'Congela tu paquete' }).evaluate((h) => {
          const fila = h.parentElement!.parentElement!;
          const forma = fila.nextElementSibling!;
          const col = fila.parentElement!.parentElement!;
          const s = getComputedStyle(col);
          const c = col.getBoundingClientRect();
          const [izq, der] = [c.left + parseFloat(s.paddingLeft), c.right - parseFloat(s.paddingRight)];
          const caja = (el: Element) => { const r = el.getBoundingClientRect(); return { x: r.left - izq, sobra: der - r.right, ancho: r.width }; };
          return { fila: caja(fila), forma: caja(forma) };
        });
        for (const [que, q] of Object.entries(m)) {
          expect(q.ancho, `${que} a ${width}`).toBeLessThanOrEqual(920);
          if (width === 1440) expect(Math.abs(q.x - q.sobra), `${que} al centro a 1440`).toBeLessThanOrEqual(1);
          else expect(q.x, `${que} a la izquierda a 1280`).toBeCloseTo(0, 0);
        }
      }
      await migaDeCongelar(page);
    });

    test('mandarla: «Solicitud enviada.» con sus datos; retirarla: el aviso y el formulario otra vez', async ({ page }, info) => {
      suAncho(info.project.name);
      const d = datos();
      await visit(page, '/congelar');
      // Computadora: la campana sola en la orilla derecha de la página, fuera de los 920 px del título (`.pc-top`), y no
      // brinca al mandar la solicitud.
      const campana = page.getByRole('button', { name: /^Tus avisos/ });
      const antes = esComputadora(page) ? await enPagina(page, campana) : null;
      if (antes) {
        const titulo = await enPagina(page, page.getByRole('heading', { level: 1, name: 'Congela tu paquete' }));
        expect(antes.x).toBeGreaterThanOrEqual(titulo!.x + 920);
      }
      await page.getByRole('radio', { name: 'Viaje' }).check({ force: true });
      await dia(page, d.desde).click();
      await dia(page, d.hasta).click();
      await enviar(page).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Solicitud enviada.' })).toBeVisible();
      if (antes) expect(await enPagina(page, campana)).toEqual(antes);
      await expect(page.getByText('Viaje', { exact: true })).toBeVisible();
      await expect(page.getByText(/^Del /)).toBeVisible();
      await expect(page.getByText(/^Tu paquete vencería el /)).toBeVisible();
      await expect(page.getByText('Regresaría a tu paquete')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Volver a Mis clases' })).toHaveAttribute('href', '/mis-clases');
      await revisarAccesibilidad(page);

      // Al volver a abrirla dice «en revisión».
      await visit(page, '/congelar');
      await expect(page.getByRole('heading', { level: 1, name: 'Tu solicitud está en revisión.' })).toBeVisible();
      await page.getByRole('button', { name: 'Retirar solicitud' }).click();
      const listo = page.locator('[data-aviso]').filter({ hasText: 'Retiraste tu solicitud. Tu paquete sigue igual.' });
      await expect(listo).toBeVisible();
      await expect(page.getByRole('heading', { level: 1, name: 'Congela tu paquete' })).toBeVisible();
      await avisoArriba(page);
      // Al tocar un día (o un motivo) el aviso se cierra (revisión del 2026-12-05, I1) y, en celular, el resumen fijo
      // abajo queda a la vista.
      // Enseguida, mucho antes de los 6 s en que se iría solo (AVISO_DURA_MS): si no, pasaría aunque tocar no lo cerrara.
      await expect(listo).toBeVisible();
      await dia(page, d.desde).click();
      await expect(listo).toHaveCount(0, { timeout: 1500 });
      await expect(page.locator('[data-aviso]')).toHaveCount(0, { timeout: 1500 });
      await expect(page.getByText(`Desde el ${d.desde}. Ahora toca el último día.`).filter({ visible: true })).toBeInViewport({ ratio: 1 });
    });
  });
}

test.describe('Congelar: en pausa', () => {
  test.use({ storageState: auth2d('congela-pausa') });

  test('«Sigue el…», sus datos y «Quitar la pausa» lleva a su ventana en Mis clases', async ({ page }) => {
    await visit(page, '/congelar');
    await expect(page.getByRole('heading', { level: 1, name: 'Tu paquete está en pausa.' })).toBeVisible();
    await expect(page.getByText(/^Sigue el .+\. Mientras, tus días no corren\.$/)).toBeVisible();
    await expect(page.getByText('Si la quitas hoy')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Quitar la pausa' })).toHaveAttribute('href', /^\/mis-clases\?quitar=pausa&paquete=[0-9a-f-]{36}$/);
    if (esComputadora(page)) await expect(page.getByRole('link', { name: 'Mis clases' }).filter({ visible: true }).first()).toBeVisible();
    else {
      await expect(page.getByRole('link', { name: 'Regresar a Mis clases' })).toBeVisible();
      // Sin la barra de abajo: los botones van hasta abajo, como el dibujo (2026-12-05).
      await expect(page.getByRole('navigation', { name: 'Secciones' })).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Volver a Mis clases' })).toBeInViewport({ ratio: 1 });
    }
    await revisarAccesibilidad(page);
  });
});

test.describe('Mis clases: en pausa y sin clases', () => {
  test.use({ storageState: auth2d('congela-pausa') });

  // Decidido por el usuario el 2026-12-05: ya puede reservar los días de después de la pausa.
  test('dice desde cuándo puede reservar y ofrece «Ver el horario»', async ({ page }) => {
    await visit(page, '/mis-clases');
    await expect(page.getByText(/^No tienes clases reservadas\. Puedes reservar desde (mañana, )?(el )?\S+ \d+\.$/).filter({ visible: true })).toBeVisible();
    // Abre en ese día si ya está entre los días abiertos del horario (revisión del 2026-12-05, M1); si no, en hoy.
    const ver = page.getByRole('main').getByRole('link', { name: 'Ver el horario' }).filter({ visible: true });
    await expect(ver).toHaveAttribute('href', /^\/(\?dia=\d{4}-\d{2}-\d{2})?$/);
    const dia = new URLSearchParams((await ver.getAttribute('href'))!.split('?')[1] ?? '').get('dia');
    if (dia) {
      await ver.click();
      await expect(page).toHaveURL((u) => u.pathname === '/' && u.searchParams.get('dia') === dia);
      // El día elegido en la tira es ese (su número, el de «desde»).
      await expect(page.getByRole('group', { name: 'Días' }).getByRole('button', { pressed: true })).toHaveAccessibleName(new RegExp(` ${Number(dia.slice(8))}(,|$)`));
    }
  });
});

test.describe('Mis clases: en pausa y sin clases, más allá de los días abiertos', () => {
  test.use({ storageState: auth2d('congela-lejos') });

  // Decidido por el usuario el 2026-12-05 (I2, opción a): si el día en que vuelve a poder reservar cae más allá de los
  // días abiertos del horario, solo el texto: sin «Ver el horario» ni, en computadora, «Reservar otra clase».
  test('dice desde cuándo puede reservar, sin «Ver el horario» ni «Reservar otra clase»', async ({ page }) => {
    await visit(page, '/mis-clases');
    await expect(page.getByText(/^No tienes clases reservadas\. Puedes reservar desde el \S+ \d+\.$/).filter({ visible: true })).toBeVisible();
    await expect(page.getByRole('main').getByRole('link', { name: 'Ver el horario' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Reservar otra clase' })).toHaveCount(0);
    await revisarAccesibilidad(page);
  });
});

test.describe('Congelar: sin paquete', () => {
  test.use({ storageState: NUNCA });

  test('«No tienes un paquete que congelar.» con «Ver paquetes»', async ({ page }) => {
    await visit(page, '/congelar');
    await expect(page.getByRole('heading', { level: 1, name: 'No tienes un paquete que congelar.' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ver paquetes' })).toHaveAttribute('href', '/paquetes');
  });
});

// Tarea 17: los estados de después que solo se miran (los comparten los dos anchos), el paquete en fila, uno que no es
// suyo y el aviso del vencimiento (scripts/e2e-prepare.ts: `congela-revision`, `-aceptada`, `-nosepudo`, `-usada`,
// `-fila` y `-vence`).

/** Pausa aceptada que todavía no empieza (revisión C3): solo las fechas, sin el día de la semana ni frase de apoyo. */
const ACEPTADA = /^Del [^.]+\.$/;

const ESTADOS: [string, string, string | null][] = [
  ['revision', 'Tu solicitud está en revisión.', 'Retirar solicitud'],
  // El título de la pausa aceptada que todavía no empieza lo revisa Fable (paso 7 de la tarea 17); si lo cambia, cambia aquí.
  ['aceptada', 'Tu pausa está aceptada.', 'Quitar la pausa'],
  ['nosepudo', 'No se pudo congelar tu paquete.', 'Pedir otras fechas'],
  ['usada', 'Ya usaste la pausa de este paquete.', null],
];
for (const [cuenta, titulo, accion] of ESTADOS) {
  test.describe(`Congelar: ${titulo}`, () => {
    test.use({ storageState: auth2d(`congela-${cuenta}`) });

    test('se ve con sus datos y su botón', async ({ page }) => {
      await visit(page, '/congelar');
      await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible();
      // La campana, una sola a la vista en cada estado (la de celular en la cabecera; la de computadora, arriba a la derecha).
      await expect(page.locator('[aria-label^="Tus avisos"]').filter({ visible: true })).toHaveCount(1);
      if (accion) await expect(page.getByRole('button', { name: accion }).or(page.getByRole('link', { name: accion }))).toBeVisible();
      if (cuenta === 'revision') {
        await expect(page.getByText('Viaje', { exact: true })).toBeVisible();
        await expect(page.getByText(/^Tu paquete vencería el /)).toBeVisible();
      }
      if (cuenta === 'aceptada') {
        await expect(page.getByText(ACEPTADA)).toBeVisible();
        // Todavía no empieza: «Si la quitas», sin «hoy».
        await expect(page.getByText('Si la quitas', { exact: true })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Quitar la pausa' })).toHaveAttribute('href', /^\/mis-clases\?quitar=pausa&paquete=[0-9a-f-]{36}$/);
      }
      if (esComputadora(page)) await migaDeCongelar(page);
      // La quitó antes de que empezara: no se dicen fechas (revisión C10).
      if (cuenta === 'usada') await expect(page.getByText('Cada paquete se congela una sola vez. Quitaste su pausa antes de que empezara.')).toBeVisible();
      await revisarAccesibilidad(page);
      if (cuenta === 'nosepudo') {
        await expect(page.getByText('El equipo te escribió: «Esas fechas ya están muy cerca. Pide otras y con gusto.»')).toBeVisible();
        await expect(page.getByRole('link', { name: 'Escríbenos' })).toHaveAttribute('href', '/cuenta/escribenos');
        // B6 (3e): todo el bloque (ícono, título, texto y botones) al centro de la pantalla, también a lo alto; los botones
        // ya no van pegados abajo (24 px bajo el texto).
        const bloque = await page.getByRole('heading', { level: 1, name: titulo }).evaluate((h) => {
          const caja = h.parentElement!.parentElement!;
          const [a, z] = [caja.firstElementChild!.getBoundingClientRect(), caja.lastElementChild!.getBoundingClientRect()];
          const texto = h.parentElement!.getBoundingClientRect();
          return { centro: (a.top + z.bottom) / 2, alto: window.innerHeight, aire: z.top - texto.bottom };
        });
        expect(Math.abs(bloque.centro - bloque.alto / 2), `al centro a lo alto (${bloque.centro} de ${bloque.alto})`).toBeLessThan(esComputadora(page) ? 60 : 30);
        expect(bloque.aire, 'los botones a 24 px del texto').toBeCloseTo(24, 0);
        // `b-con-1280`: en computadora el botón mide 520, como el texto (antes 440); en celular, lo ancho de la columna.
        if (esComputadora(page)) expect(Math.round((await page.getByRole('button', { name: 'Pedir otras fechas' }).boundingBox())!.width)).toBe(520);
        // Solo cambia la pantalla: pedir otras fechas no le avisa nada al servidor.
        await page.getByRole('button', { name: 'Pedir otras fechas' }).click();
        await expect(page.getByRole('heading', { level: 1, name: 'Congela tu paquete' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Enviar solicitud' })).toBeDisabled();
      }
    });
  });
}

test.describe('Pausa aceptada en Mis clases y en Paquetes', () => {
  test.use({ storageState: auth2d('congela-aceptada') });

  test('en Mis clases y en el boleto de Paquetes, solo las fechas (revisión C3 y dibujo de la 4c)', async ({ page }) => {
    await visit(page, '/mis-clases');
    if (esComputadora(page)) {
      await expect(page.getByText('Pausa aceptada', { exact: true }).filter({ visible: true }).first()).toBeVisible();
      await expect(page.getByText(/^(Del .+ al|El) \d+ de [a-z]+\.$/).filter({ visible: true })).toHaveCount(1);
    } else {
      // C9 (crítica 1): en un renglón, «Pausa del 21 al 25 dic» y «Quitar».
      await expect(page.getByText(/^Pausa (del \d+( [a-z]{3})? al \d+ [a-z]{3}|el \d+ [a-z]{3})$/).filter({ visible: true })).toHaveCount(1);
      await expect(page.getByRole('link', { name: 'Quitar la pausa' }).filter({ visible: true })).toHaveText('Quitar');
    }
    await expect(page.getByText(/no podrás reservar/)).toHaveCount(0);
    await visit(page, '/paquetes');
    await expect(page.getByRole('link', { name: /^Pausa aceptada/ }).filter({ visible: true }).first()).toHaveAttribute('href', '/mis-clases');
    await expect(page.getByText(ACEPTADA).filter({ visible: true }).first()).toBeVisible();
  });
});

test.describe('«No se pudo congelar tu paquete» en Mis clases', () => {
  test.use({ storageState: auth2d('congela-nosepudo') });

  test('el ícono va con el primer renglón, también cuando el título baja a dos (la columna de 280)', async ({ page }) => {
    await visit(page, '/mis-clases');
    const titulo = page.getByText('No se pudo congelar tu paquete', { exact: true }).filter({ visible: true });
    const m = await titulo.evaluate((t) => {
      const r = document.createRange();
      r.selectNodeContents(t);
      const renglones = [...r.getClientRects()];
      const icono = t.parentElement!.querySelector('svg')!.getBoundingClientRect();
      return { renglones: renglones.length, aparte: Math.abs(icono.top + icono.height / 2 - (renglones[0].top + renglones[0].height / 2)) };
    });
    expect(m.renglones).toBe(esComputadora(page) ? 2 : 1);
    expect(m.aparte).toBeLessThanOrEqual(1);
  });
});

test.describe('Congelar: paquetes en fila', () => {
  test.use({ storageState: auth2d('congela-fila') });

  test('el de la fila todavía no se congela; uno que no es suyo abre el suyo; Mis clases dice cuál sigue', async ({ page }) => {
    const d = datos17();
    await visit(page, `/congelar?paquete=${d.fila}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Tu paquete todavía no empieza.' })).toBeVisible();
    await expect(page.getByText('Lo puedes congelar cuando empiece.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Volver a Mis clases' })).toHaveAttribute('href', '/mis-clases');
    await revisarAccesibilidad(page);

    // El paquete de otra alumna: no lo abre ni dice nada de él; enseña el suyo, el que está usando.
    for (const url of [`/congelar?paquete=${d.ajeno}`, '/congelar?paquete=no-existe', '/congelar']) {
      await visit(page, url);
      await expect(page.getByRole('heading', { level: 1, name: 'Congela tu paquete' })).toBeVisible();
      await expect(page.getByText(/^Te quedan 8 clases · vence el /).filter({ visible: true })).toBeVisible();
    }

    // El título y la frase van en dos piezas (`Despues` de la tarea 12; revisión B3).
    await visit(page, '/mis-clases');
    await expect(page.getByText('Después: Paquete 12 clases').filter({ visible: true }).first()).toBeVisible();
    // E18: con el ícono de paquete de dos capas (`Layers2`), el mismo de la barra y el menú.
    await expect(page.getByText('Después: Paquete 12 clases').filter({ visible: true }).first().locator('xpath=ancestor::div[1]/*[name()="svg"]')).toHaveClass(/(^|\s)lucide-layers-2(\s|$)/);
    await expect(page.getByText('Empieza cuando se acabe este. Sus días cuentan desde entonces.').filter({ visible: true }).first()).toBeVisible();
  });
});

test.describe('Congelar: el paquete vence pronto', () => {
  test.use({ storageState: auth2d('congela-vence') });

  test('un día después del vencimiento se ve apagado y, al tocarlo, sale el aviso', async ({ page }) => {
    const { vence } = datos17();
    await visit(page, '/congelar');
    const despues = dia(page, vence.despues);
    await expect(despues).toHaveAccessibleName(/, no se puede$/);
    await despues.click({ force: true });
    const aviso = page.getByRole('alert').filter({ hasText: vence.aviso });
    await expect(aviso).toBeVisible();
    await expect(despues).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByText('Elige las fechas', { exact: true }).or(page.getByText('Elige un motivo', { exact: true }))).toBeVisible();
    await revisarAccesibilidad(page);
  });
});

test.describe('Quitar la pausa: dos paquetes, cada uno con su pausa', () => {
  test.use({ storageState: auth2d('quita-dos') });

  // Revisión de los casos de Fable (2026-12-05): con dos pausas, la ventana de la segunda tarjeta abría la primera.
  test('«Quitar la pausa» de la segunda tarjeta abre la pausa de ese paquete', async ({ page }) => {
    await visit(page, '/mis-clases');
    const quitar = page.getByRole('link', { name: 'Quitar la pausa' }).filter({ visible: true });
    await expect(quitar).toHaveCount(2);
    const hrefs = await quitar.evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''));
    expect(hrefs.every((h) => /^\/mis-clases\?quitar=pausa&paquete=[0-9a-f-]{36}$/.test(h))).toBe(true);
    expect(new Set(hrefs).size).toBe(2);
    // La segunda tarjeta es la del de 12, en pausa desde hoy; la primera, la del de 8, con la suya por empezar.
    await quitar.nth(1).click();
    await expect(page).toHaveURL((u) => u.search === new URL(hrefs[1], 'http://x').search);
    const ventana = page.getByRole('dialog');
    await expect(ventana.getByRole('heading', { name: '¿Quitamos la pausa?' })).toBeVisible();
    // En todos los anchos (`e-hoj-qp-390`, `h-tab-qp` y `h-win-qp` de la 4c): la fecha nueva en la etiqueta y un solo
    // renglón de apoyo, sin la tarjeta.
    await expect(ventana.getByText(/^Vencerá el \d+ de [a-z]+$/)).toBeVisible();
    await expect(ventana.getByText('Ya no podrás congelarlo otra vez.', { exact: true })).toBeVisible();
    await expect(ventana.getByText(/^Tus días vuelven a correr desde hoy/)).toHaveCount(0);
    // Sin ✕: «No, dejarla» ya es la salida (D-67, D-69; crítica 1, también en la que ya corre).
    await expect(ventana.getByRole('button', { name: 'Cerrar' })).toHaveCount(0);
    await ventana.getByRole('button', { name: 'No, dejarla' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // Y la de la primera tarjeta, la suya.
    // La pausa de este todavía no empieza (crítica 1, `m-pau-q`): cuándo se pausa, su tarjeta y «No, dejarla», sin ✕.
    await visit(page, hrefs[0]);
    await expect(page.getByRole('dialog').getByText(/^Se pausa el \d+ [a-z]{3}$/)).toBeVisible();
    await expect(page.getByRole('dialog').getByText(/^Tu paquete sigue como está y vence el \d+ de [a-z]+\.$/)).toBeVisible();
    await expect(page.getByRole('dialog').getByText('Ya no podrás congelarlo otra vez.')).toHaveCount(0);
    await expect(page.getByRole('dialog').getByRole('button', { name: 'No, dejarla' })).toBeVisible();
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Cerrar' })).toHaveCount(0);
    await expect(page.getByRole('dialog').getByText('Pausa aceptada', { exact: true })).toHaveCount(0);
    await revisarAccesibilidad(page);
  });

  // D-63: en Mis clases mandan las clases. `quita-dos`: el de 8, con su pausa por empezar; el de 12, en pausa desde hoy.
  // Crítica 1 (C9 y respuesta al choque 3): en celular y tableta la cabeza se queda con «Vence el…» y la pausa va en su
  // renglón de 51: «En pausa. Sigue el 19 dic» y «Quitar». En computadora, como antes.
  test('en pausa: «En pausa» en el lugar de «Vence el…» y, en celular, «En pausa. Sigue el…» y «Quitar» en un renglón de 51', async ({ page }) => {
    const compu = esComputadora(page);
    for (const width of compu ? [1440] : [390, 360, 768]) {
      await page.setViewportSize({ width, height: 900 });
      await visit(page, '/mis-clases');
      await expect(page.getByText('En pausa', { exact: true }).filter({ visible: true })).toHaveCount(compu ? 1 : 0);
      const sigue = compu ? page.getByText(/^Sigue el [a-záéíóú]+ \d+ de [a-z]+\.$/).filter({ visible: true }) : page.getByText(/^En pausa\. Sigue el \d+ [a-z]{3}$/).filter({ visible: true });
      await expect(sigue).toHaveCount(1);
      if (compu) continue;
      const boton = page.getByRole('link', { name: 'Quitar la pausa' }).filter({ visible: true }).nth(1);
      await expect(boton).toHaveText('Quitar');
      const [s, b] = [(await sigue.boundingBox())!, (await boton.boundingBox())!];
      expect(b.x, `a ${width}: el botón a la derecha`).toBeGreaterThanOrEqual(s.x + s.width);
      expect(Math.abs(s.y + s.height / 2 - (b.y + b.height / 2))).toBeLessThanOrEqual(1);
      expect(b.height).toBeGreaterThanOrEqual(44);
      expect(b.width).toBeGreaterThanOrEqual(44);
      expect((await sigue.locator('xpath=..').boundingBox())!.height, `a ${width}: el renglón`).toBeCloseTo(51, 0);
    }
  });

  test('«Tus paquetes» en computadora: columna de 280 a todo ancho, la tarjeta compacta y nada cortado', async ({ page }) => {
    test.skip(!esComputadora(page), 'La columna solo existe en computadora');
    for (const width of [1440, 1280, 1024]) {
      await page.setViewportSize({ width, height: 900 });
      await visit(page, '/mis-clases');
      const columna = page.getByRole('complementary', { name: 'Tus paquetes' });
      await expect(columna.getByRole('heading', { name: 'Tus paquetes' })).toBeVisible();
      expect((await columna.boundingBox())!.width, `a ${width}`).toBe(280);
      const m = await columna.evaluate((a) => {
        const tarjetas = [...a.querySelectorAll('section')];
        const pie = tarjetas[0].querySelector('a')!.getBoundingClientRect();
        const frases = [...a.querySelectorAll('section b')].filter((b) => /^clases te/.test(b.textContent!));
        return {
          tarjetas: tarjetas.map((t) => Math.round(t.getBoundingClientRect().width)),
          pie: Math.round(pie.height),
          fichas: [...a.querySelectorAll('section [role=img] i')].every((i) => i.getBoundingClientRect().width === 18),
          // Cada «clases te quedan» en un solo renglón, también junto a «12».
          renglones: frases.map((b) => { const r = document.createRange(); r.selectNodeContents(b); return new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size; }),
          corta: [a, ...tarjetas].some((t) => t.scrollWidth > t.clientWidth),
        };
      });
      expect(m, `a ${width}`).toEqual({ tarjetas: [232, 232], pie: 44, fichas: true, renglones: [1, 1], corta: false });
      await expect(columna.getByText('Paquete 12 clases', { exact: true })).toBeVisible();
    }
    await revisarAccesibilidad(page);
  });

  // B7: en dos renglones parejos; desde la quinta página de la 4c también en la ventana de tableta y de computadora
  // (`h-tab-qp-768`, `h-win-qp-1280`), que mide 520.
  test('«¿Quitamos la pausa?» va en dos renglones parejos; la ventana, de 520', async ({ page }) => {
    await visit(page, '/mis-clases');
    await page.getByRole('link', { name: 'Quitar la pausa' }).filter({ visible: true }).nth(1).click();
    const titulo = page.getByRole('dialog').getByRole('heading', { name: '¿Quitamos la pausa?' });
    const anchos = esComputadora(page) ? [1280, 1024] : [390, 360, 768];
    for (const width of anchos) {
      const cuantos = 2;
      await page.setViewportSize({ width, height: 900 });
      await expect(titulo).toBeVisible();
      const lineas = await titulo.evaluate((h) => {
        const r = document.createRange();
        r.selectNodeContents(h);
        return [...r.getClientRects()].map((q) => q.width);
      });
      expect(lineas, `a ${width}`).toHaveLength(cuantos);
      // Parejos: ninguna palabra sola.
      expect(Math.min(...lineas) / Math.max(...lineas)).toBeGreaterThan(0.6);
      if (width >= 600) expect((await page.getByRole('dialog').boundingBox())!.width, `a ${width}: la ventana`).toBe(520);
    }
  });

  // `e-hoj-qp-390` de la 4c (D-64 y D-67): sin ✕, la fecha nueva en la etiqueta y un renglón de apoyo con su copo; con un
  // error, el error va solo. La hoja mide 305 a 390 × 844 (312 con error) en el dibujo: no pasa de 85 % ni rueda.
  test('«¿Quitamos la pausa?» en celular: sin ✕, un renglón de apoyo y, con error, el error solo', async ({ page, context }) => {
    test.skip(esComputadora(page), 'La hoja de celular');
    await visit(page, '/mis-clases');
    await page.getByRole('link', { name: 'Quitar la pausa' }).filter({ visible: true }).nth(1).click();
    const ventana = page.getByRole('dialog');
    const etiqueta = ventana.getByText(/^Vencerá el \d+ de [a-z]+$/);
    const apoyo = ventana.getByText('Ya no podrás congelarlo otra vez.', { exact: true });
    for (const [width, height] of [[390, 844], [360, 740]] as const) {
      await page.setViewportSize({ width, height });
      await expect(etiqueta).toBeVisible();
      await expect(ventana.getByRole('button', { name: 'Cerrar' })).toHaveCount(0);
      // Nada cortado: la etiqueta y el renglón caben en su ancho.
      for (const t of [etiqueta, apoyo]) expect(await t.evaluate((e) => e.scrollWidth <= e.clientWidth), `a ${width}`).toBe(true);
      // 4c, quinta página, grupo 18 (`h-360-qp`): el apoyo corto cabe en un renglón también a 360.
      const renglones = await apoyo.evaluate((e) => {
        const r = document.createRange();
        r.selectNodeContents(e);
        return new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size;
      });
      expect(renglones, `a ${width}: el apoyo en un renglón`).toBe(1);
      const caja = (await ventana.boundingBox())!;
      expect(caja.height, `a ${width}`).toBeLessThanOrEqual(height * 0.85 + 0.5);
      expect(await ventana.evaluate((h) => h.scrollHeight - h.clientHeight), `a ${width}`).toBeLessThanOrEqual(1);
    }
    // Sin internet al quitarla: el error toma el lugar del renglón de apoyo.
    await context.setOffline(true);
    await ventana.getByRole('button', { name: 'Quitar la pausa' }).click();
    await expect(ventana.getByRole('alert')).toBeVisible();
    // `.d2-ca .pie .e2-err` (1.2 de la comparación de la tanda 3): el círculo con «i» y el texto juntos, a 6 px, al centro
    // del pie; el texto a la izquierda, también en dos renglones (antes el ícono quedaba en la orilla y el texto al centro).
    const alerta = ventana.getByRole('alert');
    await expect(alerta.locator('svg')).toHaveClass(/lucide-info/);
    const junto = await alerta.evaluate((p) => {
      const ic = p.querySelector('svg')!.getBoundingClientRect();
      const texto = p.querySelector('span')!;
      const t = texto.getBoundingClientRect();
      const caja = p.getBoundingClientRect();
      return { hueco: Math.round(t.left - ic.right), alinea: getComputedStyle(texto).textAlign, centro: Math.abs((ic.left + t.right) / 2 - (caja.left + caja.right) / 2) <= 1 };
    });
    expect(junto).toEqual({ hueco: 6, alinea: 'left', centro: true });
    await expect(apoyo).toHaveCount(0);
    await expect(etiqueta).toBeVisible();
    await context.setOffline(false);
    await ventana.getByRole('button', { name: 'No, dejarla' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});

// La letra más grande del aparato o del navegador: lo que no cabe baja de renglón, no se corta, no se encima ni se parte a
// media palabra. `congela-revision` es la más justa: «12», «En revisión» y los dos botones del pie.
for (const [cuenta, cuantas] of [['quita-dos', 2], ['congela-dos', 2], ['congela-revision', 1], ['congela-nosepudo', 1]] as const) {
  test.describe(`Mis clases con la letra al 150 %: ${cuenta}`, () => {
    test.use({ storageState: auth2d(cuenta) });

    test('las tarjetas del paquete no cortan nada', async ({ page }) => {
      for (const width of esComputadora(page) ? [1440, 1024] : [390, 360]) {
        await page.setViewportSize({ width, height: 900 });
        await visit(page, '/mis-clases');
        await letraGrande(page);
        const tarjetas = page.locator('section').filter({ visible: true }).filter({ hasText: /clases? te quedan?/ });
        await expect(tarjetas).toHaveCount(cuantas);
        for (const t of await tarjetas.all()) {
          const fuera = await t.evaluate((s) => {
            const caja = s.getBoundingClientRect();
            return [...s.querySelectorAll<HTMLElement>('a,b,button,p,span,i')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && (r.right > caja.right + 0.5 || r.left < caja.left - 0.5); }).map((e) => e.textContent);
          });
          expect(fuera, `a ${width}`).toEqual([]);
          expect(await palabrasPartidas(t), `a ${width}`).toEqual([]);
        }
      }
    });
  });
}

test.describe('Congelar: dos paquetes que corren a la vez', () => {
  test.use({ storageState: auth2d('congela-dos') });

  test('el «Congelar» de cada tarjeta de Mis clases abre su paquete', async ({ page }) => {
    await visit(page, '/mis-clases');
    // El de 12 vence primero y va arriba; el de 8, en la segunda tarjeta.
    const congelar = page.getByRole('link', { name: /^Congelar( tu paquete)?$/ }).filter({ visible: true });
    await expect(congelar).toHaveCount(2);
    const hrefs = await congelar.evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    expect(hrefs.every((h) => /^\/congelar\?paquete=[0-9a-f-]{36}$/.test(h ?? ''))).toBe(true);
    expect(new Set(hrefs).size).toBe(2);
    for (const [i, quedan] of [
      [0, 12],
      [1, 8],
    ] as const) {
      await visit(page, '/mis-clases');
      await page.getByRole('link', { name: /^Congelar( tu paquete)?$/ }).filter({ visible: true }).nth(i).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Congela tu paquete' })).toBeVisible();
      await expect(page.getByText(new RegExp(`^Te quedan ${quedan} clases · vence el `)).filter({ visible: true })).toBeVisible();
    }
  });
});

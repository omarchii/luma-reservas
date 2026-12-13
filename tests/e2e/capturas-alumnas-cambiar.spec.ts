import { expect, test, type Locator, type Page, type Request, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, sinReloj } from './capturas-comun';
import { DUENA, datosAlumnas, visit } from './helpers';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_ALUMNAS, 'Solo con CAPTURAS=1 y CAPTURAS_ALUMNAS=1 (datos de Alumnas).');
test.setTimeout(240_000);
const SALIDA = 'fidelidad/alumnas';
const ALTO: Record<number, number> = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390] : info.project.name === 'computadora' ? [768, 1024, 1280, 1440] : []);
const letraGrande = async (p: Page) => p.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
const conHora = (hora: string) => new RegExp(hora.replace(/[.:]/g, '\\$&'));
const esAccion = (r: Request) => r.method() === 'POST' && !!r.headers()['next-action'];

/** Abre «Cambiarla» de su clase que se puede cambiar (por el botón y no por el id, como la prueba de navegador). */
async function foto(page: Page, info: TestInfo, nombre: string, antes?: (hoja: Locator) => Promise<void>, anchos = anchosDe(info), letra = false) {
  const d = datosAlumnas().cambiar;
  for (const ancho of anchos) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, `/panel/alumnas?alumna=${d.studentId}`);
    if (letra) await letraGrande(page);
    await page.locator('[data-vista="ficha"]').getByRole('button', { name: /^Sus clases/ }).click(); // empieza cerrada
    await page.locator('[data-vista="ficha"] [data-booking]').getByRole('button', { name: 'Cambiarla' }).first().click(); // su única clase que se puede cambiar
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('heading', { name: `Cambiar a ${d.nombre} de clase` })).toBeVisible();
    if (antes) await antes(hoja);
    await sinReloj(page);
    await quieta(page);
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`);
  }
}

test.describe('cambiar · Gerencia', () => {
  test.use({ storageState: DUENA });
  const aLaOtra = async (h: Locator) => {
    await h.getByRole('button', { name: conHora(datosAlumnas().cambiar.otraHora) }).first().click();
    await expect(h.getByRole('heading', { name: '¿En qué lugar?' })).toBeVisible();
  };
  const conLugar = async (h: Locator) => {
    await aLaOtra(h);
    await h.locator('label:has(input[type="radio"]:not([disabled]))').first().click();
    await expect(h.getByRole('button', { name: /^Pasarla al lugar \d+$/ })).toBeEnabled();
  };
  test('estados', async ({ page }, info) => {
    await foto(page, info, 'cambiar-clase');
    await foto(page, info, 'cambiar-lugar', aLaOtra);
    await foto(page, info, 'cambiar-lugar-elegido', conLugar);
  });
  test('con «Más grande»: 390 y 1024', async ({ page }, info) => {
    const anchos = info.project.name === 'telefono' ? [390] : info.project.name === 'computadora' ? [1024] : [];
    await foto(page, info, 'cambiar-clase-grande', undefined, anchos, true);
    await foto(page, info, 'cambiar-lugar-grande', conLugar, anchos, true);
  });
  /**
   * El día con mes (lo apartado, I, punto 15): solo sale si uno de los 7 días cae en otro mes (`diasParaCambiar`), o sea a
   * fin de mes. Con la fecha de hoy no hay: la prueba lo anota y no saca la foto (con `pnpm test:e2e:hora "2026-12-28 10:00"` sí).
   */
  test('el día con mes', async ({ page }, info) => {
    let hay = true;
    const alOtroMes = async (h: Locator) => {
      const dia = h.locator('b[aria-live="polite"]');
      const siguiente = h.getByRole('button', { name: 'El día siguiente' });
      while (!/ de [a-z]+$/.test((await dia.textContent()) ?? '')) {
        if ((await siguiente.getAttribute('aria-disabled')) === 'true' || (await siguiente.isDisabled())) {
          hay = false;
          return;
        }
        await siguiente.click();
      }
    };
    const anchos = anchosDe(info);
    await foto(page, info, 'cambiar-clase-otro-mes', alOtroMes, anchos.slice(0, 1));
    if (!hay) {
      info.annotations.push({ type: 'sin foto', description: 'Ninguno de los 7 días cae en otro mes: «cambiar-clase-otro-mes» no se sacó.' });
      return;
    }
    if (anchos.length > 1) await foto(page, info, 'cambiar-clase-otro-mes', alOtroMes, anchos.slice(1));
  });
});

/**
 * Los cuatro textos de «Deshacer» (lo apartado, I): «Listo» con «Deshacer», sin internet (el error con «Deshacer» otra vez),
 * deshecho y «Ya tomaron su lugar». Gastan estado (el de `cambiarLlena` no se repone): una sola vez por corrida, en
 * computadora, y cada aviso se fotografía en todos los anchos cambiando la ventana con el aviso a la vista (el de «Deshacer»
 * se pausa con el foco en su botón; los demás, con el ratón encima, como lo pausa sonner). 390 × 844 sale aquí, con la
 * ventana de computadora (escala 1, sin táctil): el aviso es el mismo.
 */
test.describe('cambiar · Gerencia · Deshacer', () => {
  test.use({ storageState: DUENA });
  test.describe.configure({ retries: 0 });
  const ANCHOS = [390, 768, 1024, 1280, 1440];
  const aviso = (page: Page, texto: RegExp) => page.locator('[data-sonner-toast]').filter({ hasText: texto });
  /** El aviso a la vista en cada ancho; `encima`: el ratón sobre el aviso tras cada cambio de ventana (lo pausa). */
  async function enCadaAncho(page: Page, nombre: string, texto: RegExp, encima: boolean) {
    for (const ancho of ANCHOS) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      const a = aviso(page, texto);
      await expect(a).toBeVisible();
      if (encima) await a.hover({ position: { x: 24, y: 12 } });
      await quieta(page);
      await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`);
    }
  }
  const abrirYPasar = async (page: Page, d: { studentId: string; otraHora: string }) => {
    await visit(page, `/panel/alumnas?alumna=${d.studentId}`);
    await page.locator('[data-vista="ficha"]').getByRole('button', { name: /^Sus clases/ }).click();
    await page.locator('[data-vista="ficha"] [data-booking]').getByRole('button', { name: 'Cambiarla' }).first().click();
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('button', { name: /Aquí está/ })).toBeVisible({ timeout: 15_000 });
    await hoja.getByRole('button', { name: conHora(d.otraHora) }).first().click();
    await hoja.locator('label:has(input[type="radio"]:not([disabled]))').first().click();
    await hoja.getByRole('button', { name: /^Pasarla al lugar \d+$/ }).click();
    await expect(hoja).toBeHidden();
  };

  test('los cuatro textos', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Gasta estado: una vez, en computadora (con 390 incluido).');
    const d = datosAlumnas().cambiar;
    await page.setViewportSize({ width: 1280, height: ALTO[1280] });
    await abrirYPasar(page, d);
    // «Listo» con «Deshacer»: el foco en su botón lo pausa (`pauseUndoToasts`).
    const listo = new RegExp(`Listo\\. ${d.nombre} pasó a`);
    await aviso(page, listo).getByRole('button', { name: 'Deshacer' }).focus();
    await enCadaAncho(page, 'cambiar-deshacer-listo', listo, false);

    // Sin internet: la acción de deshacer no llega.
    await page.route('**/*', (route) => (esAccion(route.request()) ? route.abort('internetdisconnected') : route.continue()));
    await aviso(page, listo).getByRole('button', { name: 'Deshacer' }).click();
    const sinRed = /No se pudo deshacer\./;
    await enCadaAncho(page, 'cambiar-deshacer-sin-red', sinRed, true);
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    // Deshecho: «Deshacer» del error, ya con internet.
    await aviso(page, sinRed).getByRole('button', { name: 'Deshacer' }).click();
    const volvio = new RegExp(`Listo\\. ${d.nombre} volvió a`);
    await enCadaAncho(page, 'cambiar-deshacer-hecho', volvio, true);
    await page.mouse.move(1, 1);
    await expect(aviso(page, volvio)).toBeHidden({ timeout: 15_000 });

    // Ya tomaron su lugar: la de `cambiarLlena` (su lugar de antes se ofrece al soltarlo).
    const ll = datosAlumnas().cambiarLlena;
    await page.setViewportSize({ width: 1280, height: ALTO[1280] });
    await abrirYPasar(page, ll);
    const listoLl = /Listo\. /;
    await aviso(page, listoLl).getByRole('button', { name: 'Deshacer' }).click();
    const tomaron = /Ya tomaron su lugar de/;
    await enCadaAncho(page, 'cambiar-deshacer-ocupado', tomaron, true);
  });
});

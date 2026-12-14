import { expect, test, type Page } from '@playwright/test';
import { ANCHOS, esComputadora, textosDe, visit } from './alumna-helpers';
import { fotoFija } from './capturas-comun';

// Capturas de «Aceptar los textos» (D2, `textos6` del bloque 6), para compararlas con el dibujo (`capta-p6.cjs`). Solo con
// CAPTURAS=1 y CAPTURAS_AJUSTES=1. Quedan en fidelidad/alumna/textos-<ancho>/ (no va a git). Solo miran, menos «gracias» (acepta de
// verdad, con su propia alumna). Con CAPTURAS_ESCENA_AJUSTES=1 los datos son los del dibujo (Sofía, «Cancelaciones», «Vigencia de
// los paquetes», Privacidad con su lista); la fecha de «Vale desde…» queda como el dibujo (9 de diciembre). Sus sesiones:
// `textosDe(…)` (con `pnpm fotos` entran solas).
// Celular a 390 × 844 y tableta a 768 × 1024 (proyecto del teléfono); computadora a 1024, 1280 y 1440.
test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_AJUSTES, 'Solo con CAPTURAS=1 y CAPTURAS_AJUSTES=1');
test.setTimeout(240_000);
test.use({ deviceScaleFactor: 1 });

const ACCION = (r: { method(): string; headers(): Record<string, string> }) => r.method() === 'POST' && !!r.headers()['next-action'];
const anchos = (page: Page) => (esComputadora(page) ? [[1024, 768], [1280, 800], [1440, 900]] : [[390, 844], [768, 1024]]);

async function foto(page: Page, w: number, nombre: string) {
  await page.mouse.move(0, 0);
  await page.waitForTimeout(900);
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished.catch(() => undefined))));
  await fotoFija(page, `fidelidad/alumna/textos-${w}/${nombre}.png`);
}

async function cadaAncho(page: Page, hacer: (w: number) => Promise<void>) {
  for (const [w, h] of anchos(page)) {
    await page.setViewportSize({ width: w, height: h });
    await hacer(w);
  }
}

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`textos (${ancho})`, () => {
    test.beforeEach(async ({}, info) => test.skip(info.project.name !== proyecto, 'Una vez por ancho'));

    test.describe('un texto', () => {
      test.use({ storageState: textosDe('uno', ancho) });
      test('uno, leer, salir, error y guardando', async ({ page }) => {
        await cadaAncho(page, async (w) => {
          await visit(page, '/textos');
          await expect(page.getByRole('button', { name: 'Acepto', exact: true })).toBeVisible();
          await foto(page, w, 'uno');
          await page.getByRole('button', { name: 'Leer el texto completo' }).click();
          await expect(page.getByRole('dialog')).toBeVisible();
          await foto(page, w, 'leer');
          await page.keyboard.press('Escape');
          await expect(page.getByRole('dialog')).toBeHidden();
          await page.getByRole('button', { name: 'Ahora no' }).click();
          await expect(page.getByRole('dialog')).toBeVisible();
          await foto(page, w, 'salir');
          await page.getByRole('button', { name: 'Regresar a leerlos' }).click();
          await expect(page.getByRole('dialog')).toBeHidden();
          await page.route('**/textos**', (route) => (ACCION(route.request()) ? route.abort() : route.continue()));
          await page.getByRole('button', { name: 'Acepto', exact: true }).click();
          await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toBeVisible();
          await foto(page, w, 'error');
          await page.unrouteAll();
          // Guardando: «Acepto» espera hasta después de la foto y luego se corta (nunca llega al servidor: no se acepta).
          const sueltas: (() => void)[] = [];
          await page.route('**/textos**', async (route) => {
            if (!ACCION(route.request())) return route.continue();
            await new Promise<void>((r) => sueltas.push(r));
            await route.abort();
          });
          await page.getByRole('button', { name: 'Acepto', exact: true }).click();
          await expect(page.getByText('Guardando…')).toBeVisible();
          await foto(page, w, 'guardando');
          for (const suelta of sueltas) suelta();
          await expect(page.getByText('Guardando…')).toBeHidden();
          await page.unrouteAll();
        });
      });
    });

    test.describe('dos textos', () => {
      test.use({ storageState: textosDe('dos', ancho) });
      test('dos, cargando y no se pudo cargar', async ({ page }) => {
        await cadaAncho(page, async (w) => {
          await visit(page, '/textos');
          await expect(page.getByRole('button', { name: 'Acepto los dos' })).toBeVisible();
          await foto(page, w, 'dos');
          if (ancho === 'cel') {
            await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
            await foto(page, w, 'dos-abajo');
            await page.evaluate(() => window.scrollTo(0, 0));
          }
          // Cargando: las lecturas no contestan mientras se toma la foto. En desarrollo React lee dos veces al montar y Next
          // manda las acciones una tras otra: ya sueltas, las que siguen se cortan de una vez.
          const sueltas: (() => void)[] = [];
          let soltar = false;
          await page.route('**/textos**', async (route) => {
            if (!ACCION(route.request())) return route.continue();
            if (!soltar) await new Promise<void>((r) => sueltas.push(r));
            await route.abort();
          });
          await visit(page, '/textos');
          await expect(page.getByText('Cargando…')).toBeVisible();
          await foto(page, w, 'carga');
          soltar = true;
          for (const suelta of sueltas) suelta();
          await expect(page.getByRole('heading', { name: 'No pudimos cargar los textos.' })).toBeVisible();
          await foto(page, w, 'nocarga');
          await page.unrouteAll();
        });
      });
    });
    // «Gracias, Sofía. Ya puedes seguir.» tras aceptar (`listo` del dibujo): acepta de verdad, así que una sola vez por alumna
    // (una por ancho de cel y de compu): 390 en celular, 1280 en computadora.
    test.describe('acepta', () => {
      test.use({ storageState: textosDe('acepta', ancho) });
      test('gracias', async ({ page }) => {
        const [w, h] = esComputadora(page) ? [1280, 800] : [390, 844];
        await page.setViewportSize({ width: w, height: h });
        await visit(page, '/');
        await expect(page).toHaveURL(/\/textos/);
        await page.getByRole('button', { name: 'Acepto', exact: true }).click();
        await expect(page.getByText(/^Gracias, .+\. Ya puedes seguir\.$/)).toBeVisible();
        await foto(page, w, 'gracias');
      });
    });
  });
}

import { expect, test, type Page } from '@playwright/test';
import { fotoFija } from './capturas-comun';
import { DUENA, HORARIO, visit } from './helpers';

/*
 * «¿Sacar de uso el reformer 4?» en cada estado del dibujo (vuelta 2 y grupo F del bloque 10; plan del reformer, T8), para
 * compararlo con sus fotos. Capturas `fidelidad/ajustes/<ancho>/sacar-*.png`: celular a 390 × 844 y 768; computadora a 1024
 * (también con «Más grande») y 1280.
 * - La hoja en cada estado sale del muestrario (`/panel/muestrario/sacar-reformer`, con lo que las cuentas de prueba no dan
 *   solas: cada choque, guardando, el error y los avisos). Solo con CAPTURAS=1 y CAPTURAS_AJUSTES=1.
 * - b y bs con datos de verdad (la clase llena y el puesto «Horario», scripts/e2e-datos-sacar.ts), y el aro y el error de
 *   la pantalla de verdad: además con CAPTURAS_SACAR=1. Va antes que capturas-ajustes-reformers.spec.ts (que saca el 4 y
 *   cancela su reserva), y saca todos sus anchos en la corrida de computadora.
 * No va en la red: `capturas-ajustes-*` no entra (scripts/red-filas.cjs).
 */
test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_AJUSTES, 'Solo con CAPTURAS=1 y CAPTURAS_AJUSTES=1 (datos de Ajustes).');
test.setTimeout(600_000);

const SALIDA = 'fidelidad/ajustes';
const ALTO: Record<number, number> = { 390: 844, 768: 1024, 1024: 768, 1280: 800 };
const ANCHOS: Record<string, number[]> = { telefono: [390, 768], computadora: [1024, 1280] };
const TODOS = [390, 768, 1024, 1280];
const MUESTRA = '/panel/muestrario/sacar-reformer';
const RUTA = '/panel/ajustes/reformers';

/** [nombre, estado con que abre, qué contesta al confirmar] */
const HOJAS: [string, string, string?][] = [
  ['a', 'a'],
  ['b', 'b'],
  ['bm', 'bm'],
  ['bs', 'bs'],
  ['c', 'c'],
  ['d', 'd'],
  ['h2', 'h2'],
  ['e', 'b', 'espera'],
  ['f', 'b', 'red'],
  ['h', 'una-pasa', 'h'],
  ['una-cabe', 'una-cabe'],
  ['una-dos', 'una-dos'],
  ['una-pasa', 'una-pasa'],
  ['una-cero', 'una-cero'],
  ['choque-entraron', 'b', 'entraron'],
  ['choque-caben', 'b', 'caben'],
  ['choque-ninguna', 'una-cero', 'ninguna'],
  ['choque-lugares', 'a', 'lugares'],
  ['choque-otras', 'b', 'otras'],
  ['ili-una', 'ili-una'],
  ['ili-todas', 'ili-todas'],
  ['ili-mezcla', 'ili-mezcla'],
  ['ga', 'a', 'ga'],
  ['gb', 'b', 'gb'],
  ['gc', 'c', 'gc'],
  ['listo-pasa1', 'una-cabe', 'pasa1'],
  ['listo-cancela1', 'una-cero', 'cancela1'],
  ['listo-cancela3', 'b', 'cancela3'],
  ['listo-mixto12', 'b', 'mixto12'],
  ['listo-mixto11', 'una-pasa', 'mixto11'],
];
const esListo = (n: string) => /^(g[abc]|listo-)/.test(n);

/**
 * A ese ancho, con la página ya quieta: si se toca el interruptor mientras las tarjetas aún suben (`rise`), Playwright rueda
 * la página para alcanzarlo (hasta abajo, 43-47 px a 390) y la barra de abajo se esconde al bajar. Una persona no lo ve.
 */
async function alAncho(page: Page, ancho: number, ruta: string) {
  await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
  await visit(page, ruta);
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
}
const masGrande = (page: Page) => page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));

/** La foto a ese ancho y, a 1024, otra con «Más grande» (preparada otra vez: la letra cambia la hoja). */
async function fotos(page: Page, ancho: number, nombre: string, preparar: (grande: boolean) => Promise<void>) {
  await preparar(false);
  await fotoFija(page, `${SALIDA}/${ancho}/sacar-${nombre}.png`);
  if (ancho !== 1024) return;
  await preparar(true);
  await fotoFija(page, `${SALIDA}/${ancho}/sacar-${nombre}-mas-grande.png`);
}

test.describe('la hoja, del muestrario', () => {
  test.use({ storageState: DUENA });
  for (const [nombre, estado, contesta] of HOJAS) {
    test(`sacar-${nombre}`, async ({ page }, info) => {
      for (const ancho of ANCHOS[info.project.name] ?? []) {
        await fotos(page, ancho, nombre, async (grande) => {
          await alAncho(page, ancho, `${MUESTRA}?estado=${estado}${contesta ? `&contesta=${contesta}` : ''}`);
          if (grande) await masGrande(page);
          const hoja = page.getByRole('dialog');
          await expect(hoja).toBeVisible();
          if (!contesta) return;
          await hoja.getByRole('button', { name: /^Sí, sacarlo/ }).click();
          if (contesta === 'espera') await expect(hoja.getByRole('button', { name: 'Guardando…' })).toBeVisible();
          else if (esListo(nombre)) await expect(page.locator('[data-sonner-toast]')).toHaveCount(1);
          else await expect(hoja.getByRole('alert')).toBeVisible();
          await page.mouse.move(0, 0);
        });
      }
    });
  }
});

test.describe('con datos de verdad', () => {
  test.skip(!process.env.CAPTURAS_SACAR, 'Solo con CAPTURAS_SACAR=1 (la clase llena y el puesto «Horario»)');
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'computadora', 'Todos sus anchos salen en la corrida de computadora'));

  /**
   * Abre la hoja del 4 sin confirmar: la reserva de la clase llena se queda para la otra cuenta y para las demás pruebas.
   * Devuelve el primer renglón de las que no caben (las de la semilla van antes que la de la clase llena: por hora).
   */
  const abrirCuatro = async (page: Page) => {
    await page.getByRole('switch', { name: 'Reformer 4 en uso' }).click();
    const lista = page.getByRole('dialog').getByRole('list', { name: 'No cabe en su clase' });
    await expect(lista).toBeVisible();
    return lista.getByRole('listitem').first();
  };
  /** «Renata M.»: un nombre y la inicial con punto, al final del renglón. */
  const CON_NOMBRE = /\p{Lu}\p{Ll}+ \p{Lu}\.$/u;

  test.describe('con Gerencia', () => {
    test.use({ storageState: DUENA });
    test('sacar-b-real, el aro y el error de carga', async ({ page, context }) => {
      for (const ancho of TODOS) {
        await fotos(page, ancho, 'b-real', async (grande) => {
          await alAncho(page, ancho, RUTA);
          if (grande) await masGrande(page);
          await expect(await abrirCuatro(page)).toHaveText(CON_NOMBRE);
        });
        // Mientras llegan los números, la acción no contesta: el aro en la perilla del 4.
        await fotos(page, ancho, 'espera', async (grande) => {
          await alAncho(page, ancho, RUTA);
          if (grande) await masGrande(page);
          await page.route(`**${RUTA}`, (route) => (route.request().method() === 'POST' ? undefined : route.continue()));
          await page.getByRole('switch', { name: 'Reformer 4 en uso' }).click();
          await expect(page.getByRole('switch', { name: 'Reformer 4 en uso' })).toHaveAttribute('aria-busy', 'true');
          await page.mouse.move(0, 0);
        });
        await page.unrouteAll({ behavior: 'ignoreErrors' });
        // Sin internet: el error bajo su renglón y el interruptor como estaba.
        await fotos(page, ancho, 'error-carga', async (grande) => {
          await alAncho(page, ancho, RUTA);
          if (grande) await masGrande(page);
          await context.setOffline(true);
          await page.getByRole('switch', { name: 'Reformer 4 en uso' }).click();
          await expect(page.locator('[data-reformer="4"]').getByRole('alert')).toHaveText('No se pudo cargar. Revisa tu internet y vuelve a intentar.');
          await context.setOffline(false);
          await page.mouse.move(0, 0);
        });
      }
    });
  });

  test.describe('con «Horario» (sin «Ver alumnas»)', () => {
    test.use({ storageState: HORARIO });
    test('sacar-bs-real', async ({ page }) => {
      for (const ancho of TODOS) {
        await fotos(page, ancho, 'bs-real', async (grande) => {
          await alAncho(page, ancho, RUTA);
          if (grande) await masGrande(page);
          await expect(await abrirCuatro(page)).not.toHaveText(CON_NOMBRE);
        });
      }
    });
  });
});

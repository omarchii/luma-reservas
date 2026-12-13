import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { CLAVE_CAMPANA } from '../../src/lib/panel/campanita';
import { MENU_COOKIE } from '../../src/lib/panel/menu-cookie';
import { fotoFija } from './capturas-comun';
import { BLANCO, PERFIL_PUESTO, REDES, inicioListo, visit } from './helpers';

// Las capturas del Inicio de un puesto sin clases ni alumnas y del Inicio en blanco (plan de Ajustes, E1), para ponerlas
// junto al dibujo `iniciop` (bloque 5). Solo con CAPTURAS=1 y CAPTURAS_INICIO_PUESTO=1 a la vez: sin la segunda no están
// Sofi, Bea ni los tres cambios por publicar. Quedan en fidelidad/ajustes/<ancho>/inicio-puesto-<redes|nada>.png (no va a git).
test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_INICIO_PUESTO, 'Solo con CAPTURAS=1 y CAPTURAS_INICIO_PUESTO=1');
// El servidor de desarrollo compila cada pantalla la primera vez que se abre.
test.setTimeout(240_000);

const ALTO = { 390: 844, 600: 960, 768: 1024, 1023: 768, 1024: 768, 1280: 800, 1440: 900 } as const;
type Ancho = keyof typeof ALTO;
/** El teléfono, 390 y la tableta (con `orillas`, también sus dos orillas, 600 y 1023); la computadora, 1024 con el menú abierto, 1280 y 1440. */
const anchosDe = (info: TestInfo, orillas = false): Ancho[] =>
  info.project.name === 'telefono' ? (orillas ? [390, 600, 768, 1023] : [390, 768]) : info.project.name === 'computadora' ? [1024, 1280, 1440] : [];

/** La página entera, con la ventana tan alta como ella (lo que entra suave bajo la ventana saldría sin pintar). */
async function foto(page: Page, ancho: Ancho, nombre: string) {
  const alto = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: ancho, height: Math.max(alto, ALTO[ancho]) });
  await fotoFija(page, `fidelidad/ajustes/${ancho}/inicio-puesto-${nombre}.png`, { fullPage: true });
}

for (const [nombre, sesion] of [
  ['redes', REDES],
  ['nada', BLANCO],
  ['perfil', PERFIL_PUESTO],
] as const) {
  test.describe(nombre, () => {
    test.use({ storageState: sesion });
    test(`el Inicio de ${nombre === 'redes' ? 'Sofi' : nombre === 'nada' ? 'Bea' : 'Lola'}`, async ({ page, baseURL }, info) => {
      if (nombre === 'redes') {
        // El estado del dibujo: tres cambios por publicar (scripts/e2e-inicio-puesto.ts).
        const { count } = (await (await page.request.get('/api/publicacion')).json()) as { count: number };
        expect(count).toBe(3);
      }
      await page.context().addCookies([{ name: MENU_COOKIE, value: 'abierto', url: baseURL! }]);
      await page.addInitScript((clave) => sessionStorage.setItem(clave, '1'), CLAVE_CAMPANA); // la campanita, quieta
      for (const ancho of anchosDe(info, nombre !== 'perfil')) {
        await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
        await visit(page, '/panel');
        await inicioListo(page);
        if (nombre === 'redes') await expect(page.getByRole('main').getByText('Hay 3 cambios por publicar')).toBeVisible();
        // Lola tiene su ficha: «Mi perfil» en «Hacer algo», el último, y en el menú o la barra.
        if (nombre === 'perfil') {
          await expect(page.getByRole('region', { name: 'Hacer algo' }).getByRole('link').last()).toHaveText('Mi perfil');
          await expect(page.locator('nav a:visible').filter({ hasText: 'Mi perfil' }).first()).toBeVisible();
        }
        await foto(page, ancho, nombre);
      }
    });
  });
}

// Bloque 13, partes 10 a 14: lo que no sale solo, con la sesión de Sofi en el muestrario (`?estado=puesto`, que arma el
// Inicio con las mismas piezas y su forma). Quedan en fidelidad/ajustes/<ancho>/inicio-puesto-m-<nombre>.png.
const MUESTRAS = [
  ['p10-sin', 'cam=0'],
  ['p10-uno', 'cam=1'],
  ['p11', 'atajos=no&cam=3'],
  ['p11-sin', 'atajos=no&cam=0'],
  ['p12-una', 'te=una&cam=3'],
  ['p12-tres', 'te=tres&cam=3'],
  ['p12-nocargo', 'te=nocargo&cam=3'],
  ['p13', 'perfil=si&cam=3'],
  ['p14', 'carga=si'],
] as const;

test.describe('el muestrario del puesto', () => {
  test.use({ storageState: REDES });
  for (const [nombre, query] of MUESTRAS) {
    test(nombre, async ({ page, baseURL }, info) => {
      await page.context().addCookies([{ name: MENU_COOKIE, value: 'abierto', url: baseURL! }]);
      await page.addInitScript((clave) => sessionStorage.setItem(clave, '1'), CLAVE_CAMPANA);
      for (const ancho of anchosDe(info)) {
        await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
        await visit(page, `/panel/muestrario/inicio?estado=puesto&${query}`);
        if (nombre === 'p14') await expect(page.locator('main [aria-busy="true"]')).toBeVisible();
        else await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();
        if (nombre === 'p12-nocargo') await expect(page.getByText('Esta parte no cargó.')).toBeVisible();
        await foto(page, ancho, `m-${nombre}`);
      }
    });
  }
});

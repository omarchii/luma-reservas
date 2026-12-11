import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija } from './capturas-comun';
import { DUENA, sinHuesos, visit } from './helpers';

// Capturas de Permisos, lado «Personas» (plan de Ajustes, B1), para ponerlas junto a `perm7` (bloque 7) y `perm` (bloque 5).
// Solo con CAPTURAS=1 y CAPTURAS_PERMISOS=1 (los datos los pone scripts/e2e-datos-permisos.ts). Quedan en
// fidelidad/ajustes/<ancho>/permisos-*.png: el teléfono a 390 y 768; la computadora a 1024 (menú abierto), 1280 y 1440.
test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_PERMISOS, 'Solo con CAPTURAS=1 y CAPTURAS_PERMISOS=1');
const MUCHOS = process.env.CAPTURAS_PERMISOS === 'muchos';
test.setTimeout(420_000);
test.use({ storageState: DUENA });

const ALTO = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 } as const;
type Ancho = keyof typeof ALTO;
const anchosDe = (info: TestInfo): Ancho[] => (info.project.name === 'telefono' ? [390, 768] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);

async function menuAbierto(page: Page) {
  await page.context().addCookies([{ name: 'luma_menu', value: 'abierto', url: new URL(page.url()).origin }]);
}

async function abrirFiltro(page: Page, ancho: Ancho) {
  await page.getByRole('button', { name: /^Cuáles ver:/ }).click();
  const caja = ancho >= 1024 ? page.getByRole('menu', { name: 'Cuáles ver' }) : page.getByRole('dialog', { name: 'Cuáles ver' });
  await expect(caja).toBeVisible();
  return caja;
}

test('Permisos, «Personas»', async ({ page }, info) => {
  test.skip(MUCHOS, 'Con los datos del dibujo (CAPTURAS_PERMISOS=1)');
  await visit(page, '/panel/usuarios');
  await menuAbierto(page);
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    const foto = async (nombre: string) => {
      await sinHuesos(page); // la marca de «lista» llega con el «Cargando» puesto
      await fotoFija(page, `fidelidad/ajustes/${ancho}/${nombre}.png`, { fullPage: true });
    };
    await visit(page, '/panel/usuarios');
    if (ancho >= 1024) await expect(page.locator('[data-shell]')).toHaveAttribute('style', /--menu-w:\s*14\.5rem/);
    await foto('permisos-personas');
    await abrirFiltro(page, ancho);
    await foto('permisos-filtro');
    await visit(page, '/panel/usuarios?puesto=coach');
    await foto('permisos-coaches');
    await visit(page, '/panel/usuarios?puesto=sin-puesto');
    await foto('permisos-sin-puesto');
    // Contabilidad no tiene a nadie (su clave sale al crearla): se elige en el filtro.
    await visit(page, '/panel/usuarios');
    const caja = await abrirFiltro(page, ancho);
    await (ancho >= 1024 ? caja.getByRole('menuitemradio', { name: /^Contabilidad/ }) : caja.getByRole('button', { name: /^Contabilidad/ })).click();
    await expect(page.getByRole('heading', { name: 'Todavía no hay nadie en Contabilidad' })).toBeVisible();
    await foto('permisos-sin-nadie');
  }
});

// Teresa: su invitación no salió. La lista y su cuenta, también con la letra «Más grande».
test('«Falta mandar su invitación», en la lista y en su cuenta', async ({ page, isMobile }, info) => {
  test.skip(MUCHOS, 'Con los datos del dibujo (CAPTURAS_PERMISOS=1)');
  await visit(page, '/panel/usuarios');
  await menuAbierto(page);
  const suya = page.locator('[data-persona="teresa@prueba.mx"]:visible');
  const cuenta = await suya.getByRole('link').getAttribute('href');
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    for (const letra of ['', '-mas-grande']) {
      const abre = async (ruta: string) => {
        await visit(page, ruta);
        if (letra) await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
        await expect(page.getByText('Falta mandar su invitación').locator('visible=true')).toBeVisible();
      };
      await abre('/panel/usuarios');
      await fotoFija(page, `fidelidad/ajustes/${ancho}/permisos-falta-mandar${letra}.png`, { fullPage: true });
      await abre(cuenta!);
      await fotoFija(page, `fidelidad/ajustes/${ancho}/persona-falta-mandar${letra}.png`, { fullPage: !isMobile });
    }
  }
});

// Lo que aprieta la pantalla (CAPTURAS_PERMISOS=muchos): diez puestos, nombres largos, Soporte mirando, y cada ancho también
// con la letra «Más grande». El filtro, con lo que se ve en la pantalla (sin fullPage): el menú no pasa del borde de abajo.
test.describe('con muchos puestos', () => {
  test.use({ storageState: { cookies: [], origins: [] }, actionTimeout: 15_000 });

  test('Permisos, «Personas», mira Soporte', async ({ page }, info) => {
    test.skip(!MUCHOS, 'Solo con CAPTURAS_PERMISOS=muchos');
    await page.goto('/entrar');
    await page.locator('#email').fill('soporte@prueba.mx');
    await page.locator('#password').fill('prueba-e2e-123');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/panel/, { timeout: 60_000 });
    await menuAbierto(page);
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      for (const letra of ['normal', 'mas-grande'] as const) {
        const abre = async (ruta: string) => {
          await visit(page, ruta);
          if (letra === 'mas-grande') await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
        };
        const foto = async (nombre: string, fullPage = true) => {
          await sinHuesos(page);
          await fotoFija(page, `fidelidad/ajustes/${ancho}/permisos-muchos-${nombre}-${letra}.png`, { fullPage });
        };
        const sinDesborde = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
        await abre('/panel/usuarios');
        await sinDesborde();
        await foto('personas');
        const caja = await abrirFiltro(page, ancho);
        // Ya sin moverse (la hoja sube 48 px al abrir). En una pantalla baja el menú mide al menos 240 y puede salirse.
        const abajo = async () => {
          const m = (await caja.boundingBox())!;
          return m.y + m.height;
        };
        if (ancho < 1024) await expect.poll(abajo).toBeLessThanOrEqual(ALTO[ancho] + 1);
        await foto('filtro', false);
        await page.keyboard.press('End');
        const ultima = ancho >= 1024 ? caja.getByRole('menuitemradio', { name: /^Soporte/ }) : caja.getByRole('button', { name: /^Soporte/ });
        await ultima.scrollIntoViewIfNeeded();
        await expect(ultima).toBeInViewport();
        await foto('filtro-abajo', false);
        // Los nombres más largos que caben (24 letras) no se cortan: si hace falta, «Agregar persona» baja a su renglón.
        for (const clave of ['p_coord00001', 'p_event00001', 'p_admin00001']) {
          await abre(`/panel/usuarios?puesto=${clave}`);
          await sinDesborde();
          const nombre = page.getByRole('button', { name: /^Cuáles ver:/ }).locator('.truncate');
          expect(await nombre.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
        }
        await foto('un-puesto');
        if (letra === 'normal') {
          await abre('/panel/usuarios?puesto=p_conta00001');
          await foto('un-puesto-corto');
        }
      }
    }
  });
});

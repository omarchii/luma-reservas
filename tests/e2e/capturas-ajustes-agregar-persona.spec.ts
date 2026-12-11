import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, sinReloj } from './capturas-comun';
import { DUENA, visit } from './helpers';
import { crearPuestoConPantalla, nuevaCon, quitarPuestoConPantalla } from './puestos-comun';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_AJUSTES, 'Solo con CAPTURAS=1 y CAPTURAS_AJUSTES=1: crea dos puestos con la pantalla y los quita al final.');
test.setTimeout(300_000);

const SALIDA = 'fidelidad/ajustes';
const NUEVA = '/panel/usuarios/nueva';
const ALTO: Record<number, number> = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390, 768] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);

/** Cada ancho: la página, lo que la deja en su estado y la foto. A 1024 el menú va abierto (así nace). */
async function fotoCon(page: Page, info: TestInfo, ruta: string, nombre: string, { anchos = anchosDe(info), preparar = async () => {} }: { anchos?: number[]; preparar?: () => Promise<void> } = {}) {
  for (const ancho of anchos) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, ruta);
    await preparar();
    await page.mouse.move(0, 0); // el último toque deja el ratón sobre una tarjeta y saldría como al pasarle por encima
    await page.evaluate(() => window.scrollTo(0, 0));
    await sinReloj(page);
    await quieta(page);
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, { fullPage: true });
  }
}

test.use({ storageState: DUENA });

test('agregar persona', async ({ page }, info) => {
  const masGrande = async () => void (await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande')));
  const apretados = info.project.name === 'telefono' ? [390] : [1024]; // 1024 con el menú abierto es el caso más apretado de computadora
  await fotoCon(page, info, NUEVA, 'invitar');
  await fotoCon(page, info, nuevaCon('recepcion'), 'invitar-recepcion');
  await fotoCon(page, info, NUEVA, 'invitar-mas-grande', { anchos: apretados, preparar: masGrande });
  await fotoCon(page, info, NUEVA, 'invitar-errores', {
    preparar: async () => {
      await page.getByLabel('Correo', { exact: true }).fill('sofi@');
      await page.getByRole('button', { name: 'Mandar invitación' }).click();
      await expect(page.getByText('Escribe su nombre.')).toBeVisible();
      await expect(page.getByLabel('Nombre', { exact: true })).toBeFocused();
    },
  });
  await page.route((url) => url.pathname === NUEVA, (route) => (route.request().method() === 'POST' ? route.abort('internetdisconnected') : route.fallback()));
  await fotoCon(page, info, NUEVA, 'invitar-sin-internet', {
    preparar: async () => {
      await page.getByLabel('Nombre', { exact: true }).fill('Sofi');
      await page.getByLabel('Correo', { exact: true }).fill('sofi@prueba.mx');
      await page.getByRole('button', { name: 'Mandar invitación' }).click();
      await expect(page.locator('main').getByRole('alert')).toBeFocused();
    },
  });
  await page.unrouteAll({ behavior: 'wait' });

  const redes = await crearPuestoConPantalla(page, 'Redes', ['Ver los datos del estudio', 'Editar el equipo', 'Editar la galería'].map((permiso) => ({ grupo: 'Tu página', permiso })));
  const coord = await crearPuestoConPantalla(page, 'Coordinación del estudio', [
    { grupo: 'Clases', permiso: 'Ver todas las clases' },
    { grupo: 'Alumnas', permiso: 'Ver a las alumnas' },
  ]);
  await fotoCon(page, info, nuevaCon(redes), 'invitar-cinco');
  await fotoCon(page, info, nuevaCon(redes), 'invitar-cinco-mas-grande', { anchos: apretados, preparar: masGrande });
  await quitarPuestoConPantalla(page, coord);
  await quitarPuestoConPantalla(page, redes);
});

import { expect, test, type Locator, type Page, type Route, type TestInfo } from '@playwright/test';
import { abrirReservarle, alPasoDePaquetes, aUnaClase, esAlta, esPaquetes, sinPaquetes } from './apartados-hij';
import { fotoFija, quieta, sinReloj } from './capturas-comun';
import { DUENA } from './helpers';

// Lo apartado de Alumnas, H y J (dibujo aprobado el 2026-12-12), junto a sus tarjetas del dibujo. Ninguna guarda.
test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_ALUMNAS, 'Solo con CAPTURAS=1 y CAPTURAS_ALUMNAS=1 (datos de Alumnas).');
test.setTimeout(300_000);
test.use({ storageState: DUENA });

const SALIDA = 'fidelidad/alumnas';
const ALTO: Record<number, number> = { 390: 844, 1024: 768, 1280: 800 };
type Ancho = { ancho: number; mg?: true };
const anchosDe = (info: TestInfo): Ancho[] => (info.project.name === 'telefono' ? [{ ancho: 390 }] : info.project.name === 'computadora' ? [{ ancho: 1024, mg: true }, { ancho: 1280 }] : []);

/** A cada ancho: las rutas, la hoja hasta el estado y la foto. `rutas` se pone en cada vuelta y se quita al terminar. */
async function foto(page: Page, info: TestInfo, nombre: string, abrir: (page: Page) => Promise<Locator>, hasta: (h: Locator) => Promise<void> = async () => {}, rutas?: Parameters<Page['route']>[1], despues?: () => Promise<void>) {
  for (const { ancho, mg } of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    if (rutas) await page.route('**/*', rutas);
    const h = await abrir(page);
    if (mg) await page.evaluate(() => document.documentElement.setAttribute('data-letra', 'mas-grande'));
    await hasta(h);
    await page.mouse.move(0, 0);
    await sinReloj(page);
    await quieta(page);
    await fotoFija(page, `${SALIDA}/${ancho}${mg ? '-mas-grande' : ''}/${nombre}.png`);
    // Antes de quitar las rutas: una petición detenida seguiría al servidor al quitarlas (el alta se guardaría).
    if (despues) await despues();
    if (rutas) await page.unrouteAll({ behavior: 'ignoreErrors' });
  }
}

test('H · alumna nueva: el paso de los paquetes', async ({ page }, info) => {
  const nunca = new Promise<void>(() => {});
  let alta: Route | null = null;
  // Cargando: al volver a intentar (las acciones van en fila: detener la primera detendría también la del correo).
  let detener = false;
  await foto(
    page,
    info,
    'apartados-h-cargando',
    async (p) => {
      detener = false;
      const h = await alPasoDePaquetes(p);
      detener = true;
      await h.getByRole('button', { name: 'Intentar de nuevo' }).click();
      return h;
    },
    async (h) => void (await expect(h.locator('[data-hueso]')).toHaveCount(6)),
    async (route) => {
      if (esPaquetes(route) && !detener) return route.abort('internetdisconnected');
      if (esPaquetes(route)) await nunca;
      await route.continue();
    },
  );
  await foto(page, info, 'apartados-h-error', alPasoDePaquetes, async (h) => void (await h.getByRole('alert').waitFor()), (route) => (esPaquetes(route) ? route.abort('internetdisconnected') : route.continue()));
  await foto(page, info, 'apartados-h-sin-paquetes', alPasoDePaquetes, async (h) => void (await h.getByRole('button', { name: 'Darla de alta sin paquete' }).waitFor()), (route) => (esPaquetes(route) ? sinPaquetes(route) : route.continue()));
  await foto(
    page,
    info,
    'apartados-h-guardando',
    alPasoDePaquetes,
    async (h) => {
      await h.getByRole('radio', { name: /^12 clases/ }).waitFor();
      await h.getByRole('button', { name: 'Sin paquete por ahora' }).click();
      await h.getByRole('button', { name: 'Dándola de alta…' }).waitFor();
    },
    async (route) => {
      if (!esAlta(route)) return route.continue();
      alta = route; // se detiene y se corta después de la foto: nunca llega al servidor
    },
    async () => {
      await alta?.abort('internetdisconnected').catch(() => {});
      alta = null;
    },
  );
});

test('J · reservarle desde la ficha', async ({ page }, info) => {
  await foto(page, info, 'apartados-j-paso1', abrirReservarle, async (h) => void (await h.locator('svg.lucide-calendar-check').waitFor()));
  await foto(page, info, 'apartados-j-paso2', abrirReservarle, async (h) => {
    await aUnaClase(h);
    await h.getByRole('heading', { name: '¿En qué lugar?' }).waitFor();
  });
});

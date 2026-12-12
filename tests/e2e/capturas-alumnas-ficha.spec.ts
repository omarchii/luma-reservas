import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, sinReloj } from './capturas-comun';
import { DUENA, RECEPCION, datosAlumnas, enAlumnas, visit } from './helpers';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_ALUMNAS, 'Solo con CAPTURAS=1 y CAPTURAS_ALUMNAS=1 (datos de Alumnas).');
test.setTimeout(240_000);

const SALIDA = 'fidelidad/alumnas';
const ALTO: Record<number, number> = { 390: 844, 1024: 768, 1280: 800, 1440: 900 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);
const ficha = (page: Page) => page.locator('[data-vista="ficha"]');

async function fotoCon(page: Page, info: TestInfo, ruta: string, nombre: string, abrir: (pc: boolean) => Promise<void>, anchos = anchosDe(info)) {
  for (const ancho of anchos) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, ruta);
    await abrir(ancho >= 1024);
    await sinReloj(page);
    await quieta(page);
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, { fullPage: true });
  }
}

const abrirSeccion = (page: Page, titulo: string) => async () => {
  await ficha(page).getByRole('button', { name: new RegExp(`^${titulo}`) }).click();
  await expect(ficha(page).getByRole('button', { name: new RegExp(`^${titulo}`) })).toHaveAttribute('aria-expanded', 'true');
};
const listo = (page: Page) => async () => {
  await expect(ficha(page).getByRole('heading', { level: 2 }).first()).toBeVisible();
};

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });

  test('la ficha', async ({ page }, info) => {
    const d = datosAlumnas().ficha;
    await fotoCon(page, info, enAlumnas({ alumna: d.completa.id }), 'ficha-cerrada', listo(page));
    await fotoCon(page, info, enAlumnas({ alumna: d.completa.id }), 'ficha-clases', abrirSeccion(page, 'Sus clases'));
    await fotoCon(page, info, enAlumnas({ alumna: d.completa.id }), 'ficha-clases-todas', async () => {
      await abrirSeccion(page, 'Sus clases')();
      await ficha(page).getByRole('button', { name: /^Ver las/ }).click();
    });
    await fotoCon(page, info, enAlumnas({ alumna: d.completa.id }), 'ficha-historial', abrirSeccion(page, 'Lo que ha pasado'));
    await fotoCon(page, info, enAlumnas({ alumna: d.completa.id }), 'ficha-datos', abrirSeccion(page, 'Sus datos'));
    await fotoCon(page, info, enAlumnas({ alumna: d.ilimitado.id }), 'ficha-ilimitado', listo(page));
    await fotoCon(page, info, enAlumnas({ alumna: d.sinNada.id }), 'ficha-sin-nada', listo(page));
    await fotoCon(page, info, enAlumnas({ alumna: d.dieciseis.id }), 'ficha-dieciseis', listo(page));
    await fotoCon(page, info, `${enAlumnas({ alumna: d.completa.id })}&fallar=ficha`, 'ficha-error', async () => {
      await expect(page.getByRole('heading', { name: 'No pudimos abrir su ficha' })).toBeVisible();
    });
    await fotoCon(page, info, enAlumnas({ alumna: d.completa.id }), 'ficha-reservarle', async () => {
      await ficha(page).getByRole('button', { name: 'Reservarle', exact: true }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
    });
  });

  test('con «Más grande»: 390 y 1024', async ({ page }, info) => {
    const d = datosAlumnas().ficha;
    const anchos = info.project.name === 'telefono' ? [390] : info.project.name === 'computadora' ? [1024] : [];
    // «Más grande» en Cuenta: la letra de todo el panel (globals.css); la ficha mide en rem y debe crecer sin cortarse.
    const masGrande = async () => {
      await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
    };
    await fotoCon(page, info, enAlumnas({ alumna: d.completa.id }), 'ficha-mas-grande', async () => {
      await listo(page)();
      await masGrande();
    }, anchos);
    await fotoCon(page, info, enAlumnas({ alumna: d.dieciseis.id }), 'ficha-dieciseis-mas-grande', async () => {
      await listo(page)();
      await masGrande();
      await abrirSeccion(page, 'Sus clases')();
    }, anchos);
  });

  test('computadora: poca altura y cargando', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Solo computadora');
    const d = datosAlumnas().ficha;
    await page.setViewportSize({ width: 1280, height: 760 });
    await visit(page, enAlumnas({ alumna: d.completa.id }));
    await sinReloj(page);
    await quieta(page);
    await fotoFija(page, `${SALIDA}/1280/ficha-alto-760.png`, { fullPage: true });
    // Cargando: con una ficha abierta, se toca otra en la lista y su lectura se detiene 3 s.
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.route((u) => u.searchParams.get('alumna') === d.ilimitado.id, async (r) => {
      await new Promise((h) => setTimeout(h, 3000));
      await r.continue();
    });
    // Por su liga (la lista de la 6 trae el nombre también en una forma escondida a este ancho: el primer texto no se ve).
    await page.locator('[data-vista="lista"]').getByRole('link', { name: d.ilimitado.nombre, exact: true }).click();
    await expect(ficha(page)).toHaveAttribute('aria-busy', 'true');
    await fotoFija(page, `${SALIDA}/1280/ficha-cargando.png`, { fullPage: true });
  });
});

test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });
  // La cuenta de Recepción solo entra con los datos de Clases (`preparar.setup.ts:15`, `CLASES_DATOS` de e2e-prepare): sin
  // ellos, su sesión no existe y la página es la de entrar.
  test.skip(!process.env.CAPTURAS_CLASES, 'Solo con CAPTURAS_CLASES=1 (la cuenta de Recepción).');

  test('la ficha con Recepción', async ({ page }, info) => {
    const d = datosAlumnas().ficha;
    await fotoCon(page, info, enAlumnas({ alumna: d.completa.id }), 'ficha-recepcion', listo(page));
  });
});

import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, sinReloj } from './capturas-comun';
import { DUENA, visit } from './helpers';
import { NUEVO, crearPuestoConPantalla, paginaDe, quitarPuestoConPantalla, tocar } from './puestos-comun';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_AJUSTES, 'Solo con CAPTURAS=1 y CAPTURAS_AJUSTES=1: crea «Redes» con la pantalla y lo quita al final.');
test.setTimeout(300_000);

const SALIDA = 'fidelidad/ajustes';
const ALTO: Record<number, number> = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390, 768] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);

/** Cada ancho: la página, lo que la deja en su estado y la foto. A 1024 el menú va abierto (así nace). */
async function fotoCon(page: Page, info: TestInfo, ruta: string, nombre: string, preparar: () => Promise<void> = async () => {}) {
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, ruta);
    await preparar();
    await page.mouse.move(0, 0); // el último toque deja el ratón sobre un botón y saldría como al pasarle por encima
    // Al prender permisos la página se recorre: la barra de abajo saldría en otro lugar según la corrida.
    await page.evaluate(() => window.scrollTo(0, 0));
    await sinReloj(page);
    await quieta(page);
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, { fullPage: true });
  }
}

/** «Redes» del dibujo: ver los datos del estudio, el equipo y la galería (p5-cuentas.js:10). */
const REDES = ['Ver los datos del estudio', 'Editar el equipo', 'Editar la galería'].map((permiso) => ({ grupo: 'Tu página', permiso }));

test.use({ storageState: DUENA });

test('la página del puesto', async ({ page }, info) => {
  await fotoCon(page, info, NUEVO, 'puesto-nuevo');
  await fotoCon(page, info, NUEVO, 'puesto-lleno', async () => {
    await page.getByLabel('¿Cómo se llama el puesto?').fill('Redes');
    for (const p of REDES) await tocar(page, p.grupo, p.permiso);
  });
  await fotoCon(page, info, NUEVO, 'puesto-error', async () => {
    await page.getByLabel('¿Cómo se llama el puesto?').fill('Recepción');
    await tocar(page, 'Tu página', 'Editar el equipo');
    await page.locator('[data-guardar]').click();
    await expect(page.getByText('Ya hay un puesto que se llama así. Ponle otro nombre.')).toBeVisible();
  });
  await fotoCon(page, info, paginaDe('recepcion'), 'puesto-base');
  const clave = await crearPuestoConPantalla(page, 'Redes', REDES);
  await fotoCon(page, info, paginaDe(clave), 'puesto-agregado');
  await fotoCon(page, info, paginaDe(clave), 'puesto-quitar', async () => {
    await page.getByRole('button', { name: 'Quitar este puesto' }).click();
    await expect(page.getByRole('dialog', { name: '¿Quitar el puesto de Redes?' })).toBeVisible();
  });
  await quitarPuestoConPantalla(page, clave);
});

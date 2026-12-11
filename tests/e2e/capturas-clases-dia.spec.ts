import { test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, ratonAfuera, sinReloj } from './capturas-comun';
import { COACH_CLASES, DUENA, datosClases, enClases, visit } from './helpers';

// Las capturas del día, para ponerlas junto a `clases-cel` y `clases-pc` (bloque 1), `dias6-cel` y `abrir6-pc` (bloque 6).
// No entran en `pnpm red`.
test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_CLASES, 'Solo con CAPTURAS=1 y CAPTURAS_CLASES=1 (datos de Clases).');
test.setTimeout(240_000);

const SALIDA = 'fidelidad/clases';
const ALTO: Record<number, number> = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390, 768] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);

async function foto(page: Page, info: TestInfo, ruta: string, nombre: string, letra: 'normal' | 'mas-grande' = 'normal') {
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, ruta);
    // La letra es de cada cuenta: aquí solo se cambia en la página.
    await page.evaluate((l) => document.documentElement.setAttribute('data-letra', l), letra);
    await sinReloj(page);
    await quieta(page);
    await ratonAfuera(page);
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, { fullPage: true });
  }
}

test.describe('el día · Gerencia', () => {
  test.use({ storageState: DUENA });
  test('estados', async ({ page }, info) => {
    const d = datosClases();
    await foto(page, info, enClases({ dia: d.hoy }), 'dia-hoy');
    // Como el dibujo de computadora, que siempre trae la clase a la derecha: a 1280 la rejilla de 3 cabe junto a ella.
    await foto(page, info, enClases({ dia: d.hoy, clase: d.lista.id }), 'dia-hoy-con-clase');
    await foto(page, info, enClases({ dia: d.pasado.dia }), 'dia-pasado');
    await foto(page, info, enClases({ dia: d.visto.dia }), 'dia-visto');
    await foto(page, info, enClases({ dia: d.sinAbrir.dia }), 'dia-sin-abrir');
    await foto(page, info, enClases({ dia: d.cerradoTarde.dia }), 'dia-tarde-cerrada');
    await foto(page, info, enClases({ dia: d.cerradoTodo.dia }), 'dia-cerrado');
    await foto(page, info, enClases({ dia: d.sinClases.dia }), 'dia-vacio');
    await foto(page, info, `${enClases({ dia: d.hoy })}&fallar=dia`, 'dia-error');
  });
  test('con la letra «Más grande»', async ({ page }, info) => {
    const d = datosClases();
    await foto(page, info, enClases({ dia: d.hoy }), 'dia-hoy-mas-grande', 'mas-grande');
    await foto(page, info, enClases({ dia: d.hoy, clase: d.lista.id }), 'dia-hoy-con-clase-mas-grande', 'mas-grande');
    await foto(page, info, enClases({ dia: d.pasado.dia }), 'dia-pasado-mas-grande', 'mas-grande');
    await foto(page, info, enClases({ dia: d.cerradoTarde.dia }), 'dia-tarde-cerrada-mas-grande', 'mas-grande');
  });
});

test.describe('el día · Coach', () => {
  test.use({ storageState: COACH_CLASES });
  test('estados', async ({ page }, info) => {
    const d = datosClases();
    await foto(page, info, enClases({ dia: d.hoy }), 'dia-coach');
    await foto(page, info, enClases({ dia: d.coachSinClases.dia }), 'dia-coach-vacio');
  });
});

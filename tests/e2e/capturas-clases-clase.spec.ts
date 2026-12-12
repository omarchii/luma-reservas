import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, ratonAfuera, sinReloj } from './capturas-comun';
import { CLASES_E2E, COACH_CLASES, DUENA, datosClases, enClases, visit } from './helpers';

// Una clase y pasar lista, para ponerla junto a `clase-cel` (p2) y a la columna derecha de `clases-pc` (p3) del bloque 1.
test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_CLASES, 'Solo con CAPTURAS=1 y CAPTURAS_CLASES=1 (datos de Clases).');
test.setTimeout(300_000);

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

test.describe('una clase', () => {
  test.use({ storageState: DUENA });
  test('Gerencia', async ({ page }, info) => {
    const d = datosClases();
    await foto(page, info, enClases({ dia: d.lista.dia, clase: d.lista.id }), 'clase-lista');
    await foto(page, info, enClases({ dia: d.pasado.dia, clase: d.pasado.ocho.id }), 'clase-pasada');
    await foto(page, info, enClases({ dia: d.cerradoTarde.dia, clase: d.cerradoTarde.vacia.id }), 'clase-vacia');
    await foto(page, info, enClases({ dia: d.cerradoTarde.dia, clase: d.cerradoTarde.cancelada.id }), 'clase-cancelada');
    await foto(page, info, `${enClases({ dia: d.lista.dia, clase: d.lista.id })}&fallar=clase`, 'clase-error');
    // «En espera» dentro de una clase llena (`espera8`): la de `tarde`, con sus cinco lugares y Lola en la lista
    // (scripts/e2e-prepare.ts). La lista va al final: se trae a la vista por si la columna se recorre por dentro.
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, enClases({ dia: d.tarde.dia, clase: d.tarde.id }));
      const espera = page.locator('[data-vista="clase"]').getByRole('region', { name: 'En espera' });
      await expect(espera).toBeVisible();
      await espera.scrollIntoViewIfNeeded();
      await sinReloj(page);
      await quieta(page);
      await ratonAfuera(page);
      await fotoFija(page, `${SALIDA}/${ancho}/clase-espera.png`, { fullPage: true });
    }
    // Los tres puntos abiertos: el menú chico en computadora, la hoja que sube en celular.
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
      await page.locator('[data-vista="clase"]').getByRole('button', { name: 'Más opciones de la clase' }).click();
      await quieta(page);
      await ratonAfuera(page);
      await fotoFija(page, `${SALIDA}/${ancho}/clase-mas.png`, { fullPage: true });
      // Corregir una lista pasada (la pista de cada alumna): no cambia ninguna marca.
      await visit(page, enClases({ dia: d.pasado.dia, clase: d.pasado.ocho.id }));
      await page.locator('[data-vista="clase"]').getByRole('button', { name: 'Corregir la lista' }).click();
      await quieta(page);
      await ratonAfuera(page);
      await fotoFija(page, `${SALIDA}/${ancho}/clase-corregir.png`, { fullPage: true });
    }
  });
  test('con la letra «Más grande»', async ({ page }, info) => {
    const d = datosClases();
    await foto(page, info, enClases({ dia: d.lista.dia, clase: d.lista.id }), 'clase-lista-mas-grande', 'mas-grande');
    await foto(page, info, enClases({ dia: d.cerradoTarde.dia, clase: d.cerradoTarde.cancelada.id }), 'clase-cancelada-mas-grande', 'mas-grande');
  });
});

test.describe('una clase · coach', () => {
  test.use({ storageState: COACH_CLASES });
  test('pasar lista y la nota abierta', async ({ page }, info) => {
    const d = datosClases();
    await foto(page, info, enClases({ dia: d.lista.dia, clase: d.lista.id }), 'clase-coach');
    await foto(page, info, enClases({ dia: d.lista.dia, clase: d.lista.id }), 'clase-coach-mas-grande', 'mas-grande');
    await foto(page, info, enClases({ dia: d.terminada.dia, clase: d.terminada.id }), 'clase-coach-terminada');
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
      await page.locator('[data-vista="clase"]').getByRole('button', { name: CLASES_E2E.nota }).click();
      await quieta(page);
      await ratonAfuera(page);
      await fotoFija(page, `${SALIDA}/${ancho}/clase-nota.png`, { fullPage: true });
    }
  });
});

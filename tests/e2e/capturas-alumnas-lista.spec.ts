import { test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, sinReloj } from './capturas-comun';
import { ALUMNAS_E2E, DUENA, datosAlumnas, enAlumnas, visit } from './helpers';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_ALUMNAS, 'Solo con CAPTURAS=1 y CAPTURAS_ALUMNAS=1 (datos de Alumnas).');
test.setTimeout(240_000);

const SALIDA = 'fidelidad/alumnas';
const ALTO: Record<number, number> = { 390: 844, 1024: 768, 1280: 800, 1440: 900 };
// 1024 con el menú abierto: el menú nace completo (D-46) y estas capturas no lo cierran.
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);

async function foto(page: Page, info: TestInfo, ruta: string, nombre: string, antes?: (page: Page) => Promise<void>) {
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, ruta);
    if (antes) await antes(page);
    await sinReloj(page);
    await quieta(page);
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, { fullPage: true });
  }
}

const abrirFiltros = async (page: Page) => {
  await page.locator('[data-vista="lista"]').getByRole('button', { name: /^(Todas las alumnas|Sin venir), / }).click();
  await page.getByRole('group', { name: 'Cuáles ver' }).waitFor();
};

test.describe('la lista · Gerencia', () => {
  test.use({ storageState: DUENA });
  test('estados', async ({ page }, info) => {
    const d = datosAlumnas().lista;
    const Q = ALUMNAS_E2E.lista.busqueda;
    await foto(page, info, enAlumnas({}), 'lista');
    // Como el dibujo del bloque 4: abre en «Sin venir», como si viniera del Inicio.
    await foto(page, info, enAlumnas({ filtro: 'sin_venir' }), 'lista-sin-venir');
    await foto(page, info, enAlumnas({ filtro: 'sin_venir' }), 'lista-filtros-abiertos', abrirFiltros);
    // «No han vuelto» (4b §6; `listaAlumnas`, rep-r-3.js): su renglón dice desde qué día y va sin barrita.
    await foto(page, info, enAlumnas({ filtro: 'no_han_vuelto' }), 'lista-no-han-vuelto');
    await foto(page, info, enAlumnas({ q: Q }), 'lista-busqueda');
    // Como el dibujo de computadora: la abierta marcada junto a su ficha (la ficha la llena la 7).
    await foto(page, info, enAlumnas({ q: Q, alumna: d.ids.vencenPronto }), 'lista-con-ficha');
    // Al buscar se busca entre todas: el filtro se queda en la dirección y el botón no sale. «Nadie por aquí» (un filtro sin
    // nadie) no se captura: la base de pruebas no tiene un filtro vacío fijo sin buscar; lo prueba Vitest.
    await foto(page, info, enAlumnas({ filtro: 'en_pausa', q: Q }), 'lista-busqueda-con-filtro');
    await foto(page, info, enAlumnas({ q: 'zzz nadie' }), 'lista-sin-resultados');
    await foto(page, info, `${enAlumnas({ q: Q })}&fallar=lista`, 'lista-error');
  });
  // A 1024 con el menú abierto y la letra «Más grande» (la de cada cuenta: aquí solo se cambia en la página).
  test('con la letra «Más grande»', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Solo a 1024');
    const Q = ALUMNAS_E2E.lista.busqueda;
    const d = datosAlumnas().lista;
    const letra = async (p: Page) => {
      await p.evaluate(() => document.documentElement.setAttribute('data-letra', 'mas-grande'));
    };
    for (const [ruta, nombre, antes] of [
      [enAlumnas({ filtro: 'sin_venir' }), 'lista-sin-venir', letra],
      [enAlumnas({ q: Q }), 'lista-busqueda', letra],
      [enAlumnas({ q: Q, alumna: d.ids.vencenPronto }), 'lista-con-ficha', letra],
    ] as const) {
      await page.setViewportSize({ width: 1024, height: 768 });
      await visit(page, ruta);
      await antes(page);
      await sinReloj(page);
      await quieta(page);
      await fotoFija(page, `${SALIDA}/1024-mas-grande/${nombre}.png`, { fullPage: true });
    }
  });
});

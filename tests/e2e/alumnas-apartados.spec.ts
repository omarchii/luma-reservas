import { expect, test, type Page, type Request } from '@playwright/test';
import { DUENA, SOLO_MIRA, datosAlumnas, enAlumnas, revisarAccesibilidad, visit } from './helpers';

// Lo apartado de Alumnas, grupos A a D (dibujo aprobado el 2026-12-12, `alumnas-apartados-2026-12-12`): la ficha y la lista,
// «Lo que ha pasado», la nota y «Corregir sus datos». Nada de aquí guarda: lo que manda una acción se queda esperando.

const ficha = (page: Page) => page.locator('[data-vista="ficha"]');
const tarjeta = (page: Page) => ficha(page).getByRole('region', { name: 'Su paquete' });
const tarjetaNota = (page: Page) => ficha(page).locator('section[data-seccion="nota"]');
/** Una acción de servidor (Next la manda por POST con su encabezado). */
const esAccion = (r: Request) => r.method() === 'POST' && !!r.headers()['next-action'];
/**
 * Las acciones se quedan esperando y al final se cortan (nunca llegan al servidor): «Guardando…» se queda a la vista y nada
 * se guarda. Una que solo se deja colgada pasa al servidor al quitar la ruta (`unrouteAll`) y sí guardaría.
 */
async function detenerAcciones(page: Page): Promise<() => Promise<void>> {
  let soltar = () => {};
  const espera = new Promise<void>((r) => (soltar = r));
  await page.route('**/*', async (route) => {
    if (!esAccion(route.request())) return route.continue();
    await espera;
    await route.abort();
  });
  return async () => {
    soltar();
    await page.unrouteAll({ behavior: 'wait' });
  };
}
const FECHA = '(lunes|martes|miércoles|jueves|viernes|sábado|domingo) \\d{1,2} de [a-z]+';

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });

  test('dos en fila y uno por empezar: un renglón por paquete, cada uno con su ícono', async ({ page }) => {
    await visit(page, enAlumnas({ alumna: datosAlumnas().ficha.dosEnFila.id }));
    const t = tarjeta(page);
    await expect(t.getByText('Después sigue: 12 clases. Empieza al acabarse este.', { exact: true })).toBeVisible();
    await expect(t.getByText('Luego sigue: 8 clases.', { exact: true })).toBeVisible();
    await expect(t.getByText(new RegExp(`^Por empezar: 12 clases, desde el ${FECHA}\\.$`))).toBeVisible();
    await expect(t.locator('p:has(> svg)')).toHaveCount(3);
    await revisarAccesibilidad(page);
  });

  test('sin paquete hoy y uno por empezar: la tarjeta lo dice en grande', async ({ page }) => {
    await visit(page, enAlumnas({ alumna: datosAlumnas().ficha.soloPorEmpezar.id }));
    const t = tarjeta(page);
    await expect(t.getByText('Su paquete · 12 clases', { exact: true })).toBeVisible();
    await expect(t.getByRole('heading', { name: 'Por empezar' })).toBeVisible();
    await expect(t.getByText(new RegExp(`^Desde el ${FECHA}$`))).toBeVisible();
    await expect(t.getByRole('group', { name: 'Sus 12 clases, una por círculo' }).getByText('Le queda')).toHaveCount(12);
    // No se repite abajo como renglón.
    await expect(t.getByText(/^Por empezar:/)).toHaveCount(0);
  });

  test('tras un ajuste, la etiqueta dice el ajuste con su signo', async ({ page }) => {
    // Teresa: 8 clases y un ajuste de +2 por «Corrección» (la de «Lo que ha pasado»).
    await visit(page, enAlumnas({ alumna: datosAlumnas().secciones.historial.id }));
    await expect(tarjeta(page).getByText('Su paquete · 8 clases +2', { exact: true })).toBeVisible();
  });

  test('la pantalla que no cargó lleva la cabeza de la lista; buscar quita el error', async ({ page }) => {
    await visit(page, `${enAlumnas()}?fallar=pagina`);
    const zona = page.getByRole('region', { name: 'Alumnas' });
    await expect(page.getByRole('heading', { name: 'No pudimos traer a las alumnas' })).toBeVisible();
    await expect(zona.getByRole('heading', { level: 1, name: 'Alumnas' })).toBeVisible();
    await expect(zona.getByText('El estudio', { exact: true })).toBeVisible();
    // «Alumna nueva» llega cuando el servidor dice que puede (como al cargar la lista).
    await expect(zona.getByRole('button', { name: 'Alumna nueva' }).filter({ visible: true })).toHaveCount(1);
    const buscar = zona.getByRole('searchbox', { name: 'Buscar a una alumna' });
    await buscar.fill('Teresa');
    await expect(page).toHaveURL(/q=Teresa/);
    await expect(page.locator('[data-vista="lista"]')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'No pudimos traer a las alumnas' })).toHaveCount(0);
  });

  test('«Lo que ha pasado»: cargando con forma de renglón', async ({ page }) => {
    await visit(page, enAlumnas({ alumna: datosAlumnas().secciones.historial.id }));
    const cortar = await detenerAcciones(page);
    const s = ficha(page).locator('section[data-seccion="historial"]');
    await s.getByRole('button', { name: /^Lo que ha pasado/ }).click();
    await expect(s.getByRole('status')).toBeVisible();
    await expect(s.locator('[data-renglon-hueso]')).toHaveCount(3);
    await cortar();
  });

  test('la nota: vacía dice «Borrar la nota»; con la ✕ y sin «Cancelar»; guardando, «Guardando…» y sin la ✕', async ({ page }) => {
    const d = datosAlumnas().secciones.conNota; // Sofía, con nota
    await visit(page, enAlumnas({ alumna: d.id }));
    await tarjetaNota(page).getByRole('button', { name: 'Cambiar la nota' }).click();
    const h = page.getByRole('dialog', { name: `Nota de ${d.nombre}` });
    // Con la ✕ y sin «Cancelar», que solo salía (D-69; crítica 1, 2026-12-15).
    await expect(h.getByRole('button', { name: 'Cerrar', exact: true })).toBeVisible();
    await expect(h.getByRole('button', { name: 'Cancelar' })).toHaveCount(0);
    const campo = h.getByLabel('Solo la ve el equipo');
    await campo.fill('');
    await expect(h.getByRole('button', { name: 'Borrar la nota' })).toBeEnabled();
    await campo.fill(`${d.nota} Y algo más.`);
    await expect(h.getByRole('button', { name: 'Guardar la nota' })).toBeEnabled();
    const cortar = await detenerAcciones(page);
    await h.getByRole('button', { name: 'Guardar la nota' }).click();
    await expect(h.getByRole('button', { name: 'Guardando…' })).toBeVisible();
    await expect(h.getByRole('button', { name: 'Cancelar' })).toHaveCount(0);
    await expect(h.getByRole('button', { name: 'Cerrar', exact: true })).toHaveCount(0); // mientras guarda, sin ✕
    await cortar();
    // No llegó: la nota sigue como estaba.
    await expect(h.getByRole('button', { name: 'Guardar la nota' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tarjetaNota(page).getByText(d.nota, { exact: true })).toBeVisible();
  });

  test('corregir sus datos: con la ✕ y sin «Cancelar»; guardando, «Guardando…» y sin la ✕', async ({ page }) => {
    const d = datosAlumnas().secciones.datos;
    await visit(page, enAlumnas({ alumna: d.id }));
    await ficha(page).getByRole('button', { name: /^Sus datos/ }).click();
    await ficha(page).getByRole('button', { name: 'Corregir sus datos' }).click();
    const h = page.getByRole('dialog', { name: 'Corregir sus datos' });
    // Con la ✕ y sin «Cancelar», que solo salía (D-69; crítica 1, 2026-12-15).
    await expect(h.getByRole('button', { name: 'Cerrar', exact: true })).toBeVisible();
    await expect(h.getByRole('button', { name: 'Cancelar' })).toHaveCount(0);
    await h.getByLabel('Apellido', { exact: true }).fill(`${d.apellido}x`);
    const cortar = await detenerAcciones(page);
    await h.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(h.getByRole('button', { name: 'Guardando…' })).toBeVisible();
    await expect(h.getByRole('button', { name: 'Cancelar' })).toHaveCount(0);
    await expect(h.getByRole('button', { name: 'Cerrar', exact: true })).toHaveCount(0); // mientras guarda, sin ✕
    await cortar();
    await expect(h.getByRole('button', { name: 'Guardar', exact: true })).toBeVisible();
  });
});

test.describe('quien no puede devolver ni escribir la nota', () => {
  test.use({ storageState: SOLO_MIRA });
  // La cuenta solo existe con los datos de Alumnas (con la red no se crea: `preparar.setup.ts`).
  test.skip(!!process.env.CAPTURAS && !process.env.CAPTURAS_ALUMNAS, 'Solo con los datos de Alumnas.');

  test('el círculo perdido no se toca y va apagado; la leyenda dice solo «Clase perdida»; la nota sin liga', async ({ page }) => {
    const d = datosAlumnas().ficha.completa; // Sofía: una falta y una cancelada tarde, y su nota
    await visit(page, enAlumnas({ alumna: d.id }));
    const circulos = tarjeta(page).getByRole('group', { name: /una por círculo/ });
    await expect(circulos.getByText(/^Clase perdida/)).toHaveCount(2);
    await expect(circulos.getByRole('button')).toHaveCount(0);
    await expect(tarjeta(page).getByText('Clase perdida', { exact: true })).toBeVisible();
    await expect(tarjeta(page).getByText('Clase perdida: tócala para devolvérsela.')).toHaveCount(0);
    // En «Sus clases» esas clases van sin «Devolver».
    await ficha(page).getByRole('button', { name: /^Sus clases/ }).click();
    await expect(ficha(page).getByRole('button', { name: 'Devolver', exact: true })).toHaveCount(0);
    await expect(tarjetaNota(page)).toBeVisible();
    await expect(tarjetaNota(page).getByRole('button')).toHaveCount(0);
    await revisarAccesibilidad(page);
  });

  test('sin nota y sin poder escribirla, la tarjeta de la nota no sale', async ({ page }) => {
    await visit(page, enAlumnas({ alumna: datosAlumnas().ficha.sinNada.id }));
    await expect(tarjeta(page).getByRole('heading', { name: 'Aún sin paquete' })).toBeVisible();
    await expect(tarjetaNota(page)).toHaveCount(0);
  });
});

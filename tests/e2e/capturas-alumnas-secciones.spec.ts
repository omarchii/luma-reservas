import { expect, test, type Page, type Request, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, ratonAfuera, sinReloj } from './capturas-comun';
import { DUENA, datosAlumnas, enAlumnas, visit } from './helpers';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_ALUMNAS, 'Solo con CAPTURAS=1 y CAPTURAS_ALUMNAS=1 (datos de Alumnas).');
test.setTimeout(300_000);

const SALIDA = 'fidelidad/alumnas';
const ALTO: Record<number, number> = { 390: 844, 1024: 768, 1280: 800, 1440: 900 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);
const esAccion = (r: Request) => r.method() === 'POST' && !!r.headers()['next-action'];

/** Cada ancho: la página, lo que abre (`pc`: computadora) y la foto. A 1024 el menú va abierto (así nace). */
async function fotoCon(page: Page, info: TestInfo, ruta: string, nombre: string, abrir: (pc: boolean) => Promise<void>, anchos = anchosDe(info)) {
  for (const ancho of anchos) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, ruta);
    await abrir(ancho >= 1024);
    await sinReloj(page);
    await quieta(page);
    // Las hojas, con la ventana tal cual (390 × 844 entera): en la foto de toda la página la hoja se pinta al final de ella.
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, { fullPage: !/hoja|pasada/.test(nombre) });
  }
}

test.use({ storageState: DUENA });

test('lo que ha pasado, la nota y sus datos', async ({ page }, info) => {
  const d = datosAlumnas().secciones;
  const ficha = page.locator('[data-vista="ficha"]');
  const abrirSeccion = async (titulo: string) => ficha.getByRole('button', { name: new RegExp(`^${titulo}`) }).click();
  const historial = ficha.locator('section[data-seccion="historial"]');
  const conLista = async () => {
    await abrirSeccion('Lo que ha pasado');
    await expect(historial.getByRole('listitem').first()).toBeVisible();
  };

  await fotoCon(page, info, enAlumnas({ alumna: d.historial.id }), 'historial', conLista);
  await fotoCon(page, info, enAlumnas({ alumna: d.historial.id }), 'historial-todos', async () => {
    await conLista();
    await historial.getByRole('button', { name: /^Ver los \d+$/ }).click();
  });
  await fotoCon(page, info, enAlumnas({ alumna: d.vacia.id }), 'historial-vacio', async () => {
    await abrirSeccion('Lo que ha pasado');
    await expect(historial.getByText('Todavía no hay movimientos.')).toBeVisible();
  });

  // Cargando: la lectura se queda esperando (la ruta no contesta); error: la lectura no llega.
  await page.route('**/*', (route) => (esAccion(route.request()) ? undefined : route.continue()));
  await fotoCon(page, info, enAlumnas({ alumna: d.historial.id }), 'historial-cargando', async () => {
    await abrirSeccion('Lo que ha pasado');
    await expect(historial.getByRole('status')).toBeVisible();
  });
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.route('**/*', (route) => (esAccion(route.request()) ? route.abort() : route.continue()));
  await fotoCon(page, info, enAlumnas({ alumna: d.historial.id }), 'historial-error', async () => {
    await abrirSeccion('Lo que ha pasado');
    await expect(historial.getByRole('alert')).toBeVisible();
  });
  await page.unrouteAll({ behavior: 'ignoreErrors' });

  await fotoCon(page, info, enAlumnas({ alumna: d.datos.id }), 'datos', async () => abrirSeccion('Sus datos'));
  await fotoCon(page, info, enAlumnas({ alumna: d.conNota.id }), 'nota', async () => {
    await expect(ficha.locator('section[data-seccion="nota"]')).toBeVisible();
  });
  const hojaNota = page.getByRole('dialog', { name: `Nota de ${d.conNota.nombre}` });
  await fotoCon(page, info, enAlumnas({ alumna: d.conNota.id }), 'nota-hoja', async () => {
    await ficha.getByRole('button', { name: 'Cambiar la nota' }).click();
    await expect(hojaNota).toBeVisible();
  });
  await fotoCon(page, info, enAlumnas({ alumna: d.conNota.id }), 'nota-pasada', async () => {
    await ficha.getByRole('button', { name: 'Cambiar la nota' }).click();
    await hojaNota.getByLabel('Solo la ve el equipo').fill('x'.repeat(281));
    await expect(hojaNota.getByText('Te pasaste por 1 letra')).toBeVisible();
  });
  const hojaDatos = page.getByRole('dialog', { name: 'Corregir sus datos' });
  await fotoCon(page, info, enAlumnas({ alumna: d.datos.id }), 'datos-hoja', async () => {
    await abrirSeccion('Sus datos');
    await ficha.getByRole('button', { name: 'Corregir sus datos' }).click();
    await expect(hojaDatos).toBeVisible();
  });
  // El error en el campo: el correo de otra alumna no se guarda (no cambia nada en la base).
  await fotoCon(page, info, enAlumnas({ alumna: d.datos.id }), 'datos-hoja-error', async () => {
    await abrirSeccion('Sus datos');
    await ficha.getByRole('button', { name: 'Corregir sus datos' }).click();
    await hojaDatos.getByLabel('Correo', { exact: true }).fill(d.conNota.correo);
    await hojaDatos.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(hojaDatos.getByText('Ese correo ya es de otra alumna.')).toBeVisible();
    await ratonAfuera(page); // sin el ratón encima de «Guardar»: la foto, sin su color de «pasar por encima»
  });
});

test('con «Más grande»: 390 y 1024', async ({ page }, info) => {
  const d = datosAlumnas().secciones;
  const anchos = info.project.name === 'telefono' ? [390] : info.project.name === 'computadora' ? [1024] : [];
  const ficha = page.locator('[data-vista="ficha"]');
  // «Más grande» en Cuenta: la letra de todo el panel (globals.css); todo mide en rem y debe crecer sin cortarse.
  const masGrande = () => page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
  const abrirSeccion = async (titulo: string) => ficha.getByRole('button', { name: new RegExp(`^${titulo}`) }).click();
  await fotoCon(page, info, enAlumnas({ alumna: d.datos.id }), 'datos-mas-grande', async () => {
    await masGrande();
    await abrirSeccion('Sus datos');
  }, anchos);
  await fotoCon(page, info, enAlumnas({ alumna: d.historial.id }), 'historial-mas-grande', async () => {
    await masGrande();
    await abrirSeccion('Lo que ha pasado');
    await expect(ficha.locator('section[data-seccion="historial"]').getByRole('listitem').first()).toBeVisible();
  }, anchos);
  await fotoCon(page, info, enAlumnas({ alumna: d.conNota.id }), 'nota-hoja-mas-grande', async () => {
    await masGrande();
    await ficha.getByRole('button', { name: 'Cambiar la nota' }).click();
    await expect(page.getByRole('dialog', { name: `Nota de ${d.conNota.nombre}` })).toBeVisible();
  }, anchos);
  await fotoCon(page, info, enAlumnas({ alumna: d.datos.id }), 'datos-hoja-mas-grande', async () => {
    await masGrande();
    await abrirSeccion('Sus datos');
    await ficha.getByRole('button', { name: 'Corregir sus datos' }).click();
    await expect(page.getByRole('dialog', { name: 'Corregir sus datos' })).toBeVisible();
  }, anchos);
});

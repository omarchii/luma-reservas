import { test, type Page, type TestInfo } from '@playwright/test';
import { CLAVE_CAMPANA } from '../../src/lib/panel/campanita';
import { MENU_COOKIE } from '../../src/lib/panel/menu-cookie';
import { ALTO } from './capturas-piezas-comun';
import { fotoFija } from './capturas-comun';
import { datosAlumnas, DUENA } from './helpers';

// «Llegó sin reserva» en su página del muestrario (tarea 13), para ponerla junto al dibujo (`llego-cel`, `llego-pc`). No
// entran en la red. Como `recorrerPiezas` (A1), más 1024 con la letra «Más grande» (como las de la 9): lo más apretado de la
// hoja en computadora. Ninguna toca el último botón.
test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_ALUMNAS, 'Solo con CAPTURAS=1 y CAPTURAS_ALUMNAS=1 (datos de Alumnas).');
test.setTimeout(400_000);
test.use({ storageState: DUENA });

const SALIDA = process.env.CAP_SALIDA ?? 'fidelidad/piezas';
type Ancho = { ancho: keyof typeof ALTO; mg?: true };
const anchosDe = (info: TestInfo): Ancho[] =>
  info.project.name === 'telefono' ? [{ ancho: 390 }] : info.project.name === 'computadora' ? [{ ancho: 1024 }, { ancho: 1024, mg: true }, { ancho: 1280 }, { ancho: 1440 }] : [];

let mg = false;
const abrir = async (page: Page, cual: 'muestraLlego' | 'muestraReservar' = 'muestraLlego') => {
  await page.goto(`/panel/muestrario/llego?abierta=llego&clase=${datosAlumnas().entradas[cual].id}`);
  if (mg) await page.evaluate(() => document.documentElement.setAttribute('data-letra', 'mas-grande'));
  await page.getByRole('dialog', { name: 'Reservar por una alumna' }).waitFor();
};
const buscar = (page: Page, q: string) => page.getByRole('searchbox', { name: '¿Para quién?' }).fill(q);
const elegirA = (page: Page, nombre: string) => page.getByRole('dialog').getByRole('button', { name: new RegExp(nombre) }).first().click();
const libre = (page: Page) => page.getByRole('dialog').locator('label:has(input[type="radio"]:not([disabled]))').first();
const forma = (page: Page, nombre: string) => page.getByRole('dialog').getByRole('group', { name: 'Cómo paga' }).getByRole('button', { name: new RegExp(`^${nombre}`) });
const escribirNueva = async (page: Page, email = 'marisol.captura@prueba.mx') => {
  const h = page.getByRole('dialog');
  await h.getByLabel('Nombre').fill('Marisol');
  await h.getByLabel('Apellido').fill('Aké');
  await h.getByLabel('Celular').fill('998 111 2244');
  await h.getByLabel('Correo').fill(email);
};
const aLaNueva = async (page: Page) => {
  await abrir(page);
  await buscar(page, 'Zzyzx');
  await page.getByRole('button', { name: /Es una alumna nueva/ }).click();
  await page.getByRole('dialog', { name: '¿Quién es?' }).waitFor();
};
const alPaquete = async (page: Page) => {
  await aLaNueva(page);
  await escribirNueva(page);
  await page.getByRole('button', { name: 'Seguir: su paquete' }).click();
  await page.getByRole('radio', { name: /^12 clases/ }).waitFor();
};
const alLugar = async (page: Page) => {
  await alPaquete(page);
  await page.getByRole('button', { name: 'Seguir: su lugar' }).click();
  await libre(page).click();
};
const alPago = async (page: Page) => {
  await alLugar(page);
  await page.getByRole('button', { name: 'Seguir: cómo paga' }).click();
  await forma(page, 'Efectivo').click();
};

test('llegó sin reserva', async ({ page }, info) => {
  const d = datosAlumnas();
  const pasos: [string, () => Promise<void>][] = [
    ['llego-buscar', async () => {
      await abrir(page);
      await buscar(page, 'Zzyzx');
      await page.getByRole('button', { name: /Es una alumna nueva/ }).waitFor();
    }],
    ['llego-datos', async () => {
      await aLaNueva(page);
      await escribirNueva(page);
    }],
    ['llego-existe', async () => {
      await aLaNueva(page);
      await escribirNueva(page, d.conClases.email);
      await page.getByRole('button', { name: 'Seguir: su paquete' }).click();
      await page.getByRole('alert').waitFor();
    }],
    ['llego-paquete', () => alPaquete(page)],
    ['llego-lugar', () => alLugar(page)],
    ['llego-pago', () => alPago(page)],
    ['llego-pago-dos', async () => {
      await alPago(page);
      await page.getByRole('button', { name: 'Diferentes formas de pago' }).click(); // para repartir (crítica 1, 2026-12-15)
      await forma(page, 'Tarjeta').click();
    }],
    ['llego-sin-clases', async () => {
      await abrir(page);
      await buscar(page, d.sinClases.nombre);
      await elegirA(page, d.sinClases.nombre);
      await page.getByRole('radio', { name: /^12 clases/ }).waitFor();
    }],
    ['llego-sin-clases-lugar', async () => {
      await abrir(page);
      await buscar(page, d.sinClases.nombre);
      await elegirA(page, d.sinClases.nombre);
      await page.getByRole('button', { name: 'Seguir: su lugar' }).click();
      await libre(page).click();
    }],
    ['llego-con-clases', async () => {
      await abrir(page);
      await buscar(page, d.conClases.nombre);
      await elegirA(page, d.conClases.nombre);
      await libre(page).click();
    }],
    // La reserva todavía abierta (la clase de la 14): «Le avisamos…», para mirarlo junto al de A8.
    ['llego-con-clases-aviso', async () => {
      await abrir(page, 'muestraReservar');
      await buscar(page, d.conClases.nombre);
      await elegirA(page, d.conClases.nombre);
      await libre(page).click();
    }],
  ];
  // El menú de computadora, abierto (a 1024 es cuando menos lugar queda), y la campana ya mecida: así no sale a medias.
  await page.context().clearCookies({ name: MENU_COOKIE });
  await page.addInitScript((clave) => sessionStorage.setItem(clave, '1'), CLAVE_CAMPANA);
  for (const a of anchosDe(info)) {
    mg = !!a.mg;
    await page.setViewportSize({ width: a.ancho, height: ALTO[a.ancho] });
    for (const [nombre, hasta] of pasos) {
      await hasta();
      await page.mouse.move(0, 0); // sin el ratón encima de nada
      await fotoFija(page, `${SALIDA}/${a.ancho}${a.mg ? '-mas-grande' : ''}/${nombre}.png`, { fullPage: true });
    }
  }
});

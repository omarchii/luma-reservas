import { test, type Page, type TestInfo } from '@playwright/test';
import { CLAVE_CAMPANA } from '../../src/lib/panel/campanita';
import { MENU_COOKIE } from '../../src/lib/panel/menu-cookie';
import { ALTO } from './capturas-piezas-comun';
import { fotoFija } from './capturas-comun';
import { datosAlumnas, DUENA } from './helpers';

// «Vender y reservar» y «Es una alumna nueva» dentro de reservar (tarea 14), para ponerlas junto al dibujo (`vender6-cel`,
// `vender6-pc`; `llego-cel` en sus datos). No entran en la red. Como las de la 13: 390, 1024, 1024 con «Más grande», 1280 y
// 1440. Ninguna toca el último botón de vender. Con los datos de Alumnas: CAPTURAS=1 y CAPTURAS_ALUMNAS=1.
test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_ALUMNAS, 'Solo con CAPTURAS=1 y CAPTURAS_ALUMNAS=1 (datos de Alumnas).');
test.setTimeout(400_000);
test.use({ storageState: DUENA });

const SALIDA = process.env.CAP_SALIDA ?? 'fidelidad/piezas';
type Ancho = { ancho: keyof typeof ALTO; mg?: true };
const anchosDe = (info: TestInfo): Ancho[] =>
  info.project.name === 'telefono' ? [{ ancho: 390 }] : info.project.name === 'computadora' ? [{ ancho: 1024 }, { ancho: 1024, mg: true }, { ancho: 1280 }, { ancho: 1440 }] : [];

let mg = false;
const abrir = async (page: Page) => {
  await page.goto(`/panel/muestrario/vender-y-reservar?abierta=reservar&clase=${datosAlumnas().entradas.muestraReservar.id}`);
  if (mg) await page.evaluate(() => document.documentElement.setAttribute('data-letra', 'mas-grande'));
  await page.getByRole('dialog', { name: 'Reservar por una alumna' }).waitFor();
};
const libre = (page: Page) => page.getByRole('dialog').locator('label:has(input[type="radio"]:not([disabled]))').first();
const forma = (page: Page, nombre: string) => page.getByRole('dialog').getByRole('group', { name: 'Cómo paga' }).getByRole('button', { name: new RegExp(`^${nombre}`) });
/** Hasta «Sin clases para este día» (el servidor la rechaza sin guardar). */
const alTropiezo = async (page: Page) => {
  const { sinClases } = datosAlumnas();
  await abrir(page);
  await page.getByRole('searchbox', { name: '¿Para quién?' }).fill(sinClases.nombre);
  await page.getByRole('dialog').getByRole('button', { name: new RegExp(sinClases.nombre) }).first().click();
  await libre(page).click();
  await page.getByRole('button', { name: /^Reservar en el lugar \d$/ }).click();
  await page.getByRole('heading', { name: 'Sin clases para este día' }).waitFor();
};
const alPaquete = async (page: Page) => {
  await alTropiezo(page);
  await page.getByRole('button', { name: 'Vender un paquete', exact: true }).click();
  await page.getByRole('radio', { name: /^12 clases/ }).waitFor();
};
const alLugar = async (page: Page) => {
  await alPaquete(page);
  await page.getByRole('radio', { name: /^12 clases/ }).click(); // abre sin nada elegido
  await page.getByRole('button', { name: 'Seguir: su lugar' }).click();
  await page.getByRole('button', { name: 'Seguir: cómo paga' }).waitFor();
};
const alPago = async (page: Page) => {
  await alLugar(page);
  await page.getByRole('button', { name: 'Seguir: cómo paga' }).click();
  await forma(page, 'Efectivo').click();
};

test('vender y reservar', async ({ page }, info) => {
  const pasos: [string, () => Promise<void>][] = [
    ['vyr-sin-clases', () => alTropiezo(page)],
    ['vyr-paquete', () => alPaquete(page)],
    ['vyr-lugar', () => alLugar(page)],
    ['vyr-pago', () => alPago(page)],
    ['vyr-pago-dos', async () => {
      await alPago(page);
      // Para repartir, antes «Diferentes formas de pago» (crítica 1, 2026-12-15).
      await page.getByRole('button', { name: 'Diferentes formas de pago' }).click();
      await forma(page, 'Tarjeta').click();
      await page.getByRole('dialog').getByRole('textbox', { name: 'Cuánto paga en efectivo' }).pressSequentially('1050');
    }],
    ['vyr-cortesia', async () => {
      await alLugar(page);
      await page.getByRole('button', { name: 'Seguir: cómo paga' }).click();
      await page.getByRole('button', { name: 'Es cortesía', exact: true }).click();
    }],
    ['vyr-nueva', async () => {
      await abrir(page);
      await page.getByRole('searchbox', { name: '¿Para quién?' }).fill('Zzyzx Nadie');
      await page.getByRole('button', { name: /Es una alumna nueva/ }).click();
      await page.getByRole('dialog', { name: '¿Quién es?' }).waitFor();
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

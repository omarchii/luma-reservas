import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, sinReloj } from './capturas-comun';
import { DUENA, datosAlumnas, enClases, visit } from './helpers';

// Las entradas de Alumnas dentro de Clases (plan de Alumnas, tarea 15), para ponerlas junto al dibujo. Ninguna aprieta un
// botón que guarde: «Sin clases para este día» aprieta «Reservar en el lugar …», que el servidor rechaza sin guardar.
test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_ALUMNAS, 'Solo con CAPTURAS=1 y CAPTURAS_ALUMNAS=1 (datos de Alumnas).');
test.setTimeout(420_000);
test.use({ storageState: DUENA });
const SALIDA = 'fidelidad/alumnas';
const ALTO: Record<number, number> = { 390: 844, 1024: 768, 1280: 800, 1440: 900 };
// 1024 con el menú abierto: el menú nace completo (D-46) y estas capturas no lo cierran. A 1024, además, con «Más grande».
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);
const lista = (page: Page) => page.locator('[data-vista="clase"]');
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const corto = (nombre: string) => {
  const [n, apellido] = nombre.split(' ');
  return `${n} ${apellido.charAt(0)}.`;
};
const masGrande = (page: Page) => page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));

async function foto(page: Page, info: TestInfo, nombre: string, c: { dia: string; id: string }, antes?: () => Promise<void>) {
  for (const ancho of anchosDe(info)) {
    for (const grande of ancho === 1024 ? [false, true] : [false]) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, enClases({ dia: c.dia, clase: c.id }));
      if (antes) await antes();
      if (grande) await masGrande(page);
      await sinReloj(page);
      await quieta(page);
      await fotoFija(page, `${SALIDA}/${ancho}/${nombre}${grande ? '-mas-grande' : ''}.png`);
    }
  }
}

test('las entradas de Alumnas dentro de Clases', async ({ page }, info) => {
  test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
  const e = datosAlumnas().entradas;
  const y = e.deUnaClase;
  const v = e.venderYReservar;
  const hoja = () => page.getByRole('dialog');
  const yazmin = async () => {
    await lista(page).getByRole('button', { name: new RegExp(`^${esc(corto(y.nombre))}`) }).click();
    await expect(page.getByRole('link', { name: 'Su ficha' })).toBeVisible();
  };
  const reservar = () => lista(page).getByRole('button', { name: 'Reservar por una alumna' }).click();
  const elegir = async (nombre: string) => {
    await hoja().getByRole('searchbox', { name: '¿Para quién?' }).fill(nombre);
    await hoja().getByRole('button', { name: new RegExp(esc(nombre)) }).first().click();
  };
  const sinClasesBrenda = async () => {
    await reservar();
    await elegir(v.nombre);
    await hoja().locator('label:has(input[type="radio"]:not([disabled]))').first().click();
    await hoja().getByRole('button', { name: /^Reservar en el lugar \d$/ }).click();
    await expect(hoja().getByRole('heading', { name: 'Sin clases para este día' })).toBeVisible();
  };

  await foto(page, info, 'clases-alumna', y.clase, yazmin); // sus tres círculos
  await foto(page, info, 'clases-alumna-pronto', e.porEmpezar.clase, async () => {
    await lista(page).getByRole('button', { name: new RegExp(`^${esc(corto(e.porEmpezar.nombre))}`) }).click();
    await expect(page.getByRole('link', { name: 'Su ficha' })).toBeVisible();
  }); // a menos de 6 horas: dos círculos, sin «Cambiarla» (cambio aceptado 26)
  await foto(page, info, 'clases-cambiarla', y.clase, async () => {
    await yazmin();
    await page.getByRole('button', { name: 'Cambiarla' }).click();
    await expect(hoja().getByRole('button', { name: new RegExp(esc(y.otraHora)) }).first()).toBeVisible({ timeout: 15_000 });
  });
  await foto(page, info, 'clases-cambiarla-lugar', y.clase, async () => {
    await yazmin();
    await page.getByRole('button', { name: 'Cambiarla' }).click();
    const otra = hoja().getByRole('button', { name: new RegExp(esc(y.otraHora)) }).first();
    await expect(otra).toBeVisible({ timeout: 15_000 });
    await otra.click();
    await expect(page.getByRole('dialog', { name: '¿En qué lugar?' })).toBeVisible();
  });
  await foto(page, info, 'clases-hoy', e.llego); // la clase de hoy ya empezada, con «Reservar por una alumna»
  await foto(page, info, 'clases-llego', e.llego, reservar);
  await foto(page, info, 'clases-llego-sin-clases', e.llego, async () => {
    await reservar();
    await elegir(e.sinClases.nombre);
    await expect(page.getByRole('dialog', { name: '¿Con qué entra?' })).toBeVisible();
  });
  // Caso de dinero 11 dentro de «Llegó sin reserva»: su paquete empieza mañana; no se le vende y dice por qué.
  const ns = datosAlumnas().dinero.noSirveHoy;
  await foto(page, info, 'clases-llego-no-sirve', e.llego, async () => {
    await reservar();
    await elegir(ns.nombre);
    await expect(hoja().getByRole('heading', { name: 'Sin clases para este día' })).toBeVisible();
    await expect(hoja().getByText(/^Su paquete empieza el /)).toBeVisible();
    await expect(hoja().getByRole('button', { name: 'Vender un paquete', exact: true })).toHaveCount(0);
  });
  await foto(page, info, 'clases-vender', v.clase, sinClasesBrenda);
  await foto(page, info, 'clases-vender-paquete', v.clase, async () => {
    await sinClasesBrenda();
    await hoja().getByRole('button', { name: 'Vender un paquete', exact: true }).click();
    await expect(hoja().getByLabel('Paso 1 de 3')).toBeVisible();
  });
  await foto(page, info, 'clases-nueva', v.clase, async () => {
    await reservar();
    await hoja().getByRole('searchbox', { name: '¿Para quién?' }).fill('Zzyzx Nadie');
    await hoja().getByRole('button', { name: /Es una alumna nueva/ }).click();
    await expect(page.getByRole('dialog', { name: '¿Quién es?' })).toBeVisible();
  });
});

import { expect, test, type Page } from '@playwright/test';
import { datosAlumnas, DUENA, RECEPCION } from './helpers';

// «Llegó sin reserva» en su página del muestrario (tarea 13). Ninguna prueba aprieta el último botón: lo que se guarda se
// prueba dentro de Clases (tarea 15); la venta pendiente y «Esta venta ya había quedado guardada.», en `tests/alumnas-alta.test.ts`.
test.use({ storageState: DUENA });

// La clase de las pruebas: hoy, ya empezó (`llegada: true`, sin aviso). Con `cual`, otra (la de la 14: aún se puede reservar).
const abrir = async (page: Page, cual: 'muestraLlego' | 'muestraReservar' = 'muestraLlego') => {
  await page.goto(`/panel/muestrario/llego?abierta=llego&clase=${datosAlumnas().entradas[cual].id}`);
  await expect(page.getByRole('dialog', { name: 'Reservar por una alumna' })).toBeVisible();
};
const buscar = (page: Page, q: string) => page.getByRole('searchbox', { name: '¿Para quién?' }).fill(q);
const elegirA = (page: Page, nombre: string) => page.getByRole('dialog').getByRole('button', { name: new RegExp(nombre) }).first().click();
const libre = (page: Page) => page.getByRole('dialog').locator('label:has(input[type="radio"]:not([disabled]))').first();
// Por su nombre: `getByRole('radio')` cuenta también los apagados (I3).
const doce = (page: Page) => page.getByRole('radio', { name: /^12 clases/ });
// Las formas son botones con `aria-pressed` dentro del grupo «Cómo paga» (tarea 3), no radios; los paquetes, sí.
const forma = (page: Page, nombre: string) => page.getByRole('dialog').getByRole('group', { name: 'Cómo paga' }).getByRole('button', { name: new RegExp(`^${nombre}`) });
const escribirNueva = async (page: Page, email: string) => {
  const h = page.getByRole('dialog');
  await h.getByLabel('Nombre').fill('Marisol');
  await h.getByLabel('Apellido').fill('Aké');
  await h.getByLabel('Celular').fill('998 111 2244');
  await h.getByLabel('Correo').fill(email);
};

test('la nueva: quién es, con qué entra, el lugar y cómo paga, con sus cuatro puntitos', async ({ page }, info) => {
  await abrir(page);
  await buscar(page, 'Zzyzx Nadie');
  await page.getByRole('button', { name: /Es una alumna nueva/ }).click();
  await expect(page.getByRole('dialog', { name: '¿Quién es?' })).toBeVisible();
  await expect(page.getByLabel('Paso 1 de 4')).toBeVisible();
  await escribirNueva(page, `llego-${info.project.name}-${Date.now()}@prueba.mx`);
  await page.getByRole('button', { name: 'Seguir: su paquete' }).click();
  await expect(page.getByRole('dialog', { name: '¿Con qué entra?' })).toBeVisible();
  await expect(page.getByText('Alumna nueva', { exact: true })).toBeVisible();
  // Abre con el recomendado ya elegido (como la 4 y el dibujo; 7e).
  await expect(doce(page)).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: 'Seguir: su lugar' }).click();
  await expect(page.getByRole('dialog', { name: '¿En qué lugar?' })).toBeVisible();
  await expect(page.getByLabel('Paso 3 de 4')).toBeVisible();
  await expect(page.getByText('Alumna nueva · 12 clases', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Seguir: cómo paga' })).toBeDisabled();
  await libre(page).click();
  await page.getByRole('button', { name: 'Seguir: cómo paga' }).click();
  await expect(page.getByRole('dialog', { name: '¿Cómo paga Marisol?' })).toBeVisible();
  await expect(page.getByLabel('Paso 4 de 4')).toBeVisible();
  await expect(page.getByText(/^Hoy, .* · lugar \d$/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Elige cómo paga' })).toBeDisabled();
  await forma(page, 'Efectivo').click();
  await expect(forma(page, 'Efectivo')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: /^Ya pagó \$[\d,]+: reservar$/ })).toBeEnabled();
  await expect(page.getByText(/Vender paquete/)).toHaveCount(0);
  // «Regresar» y la ✕ (D-69; crítica 1, 2026-12-15).
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Cerrar', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Regresar' }).click(); // lo elegido se queda
  await expect(page.getByRole('button', { name: 'Seguir: cómo paga' })).toBeEnabled();
});

test('la nueva con el correo de otra: lo dice antes de seguir', async ({ page }) => {
  const d = datosAlumnas();
  await abrir(page);
  await buscar(page, 'Zzyzx Nadie');
  await page.getByRole('button', { name: /Es una alumna nueva/ }).click();
  await escribirNueva(page, d.conClases.email);
  await page.getByRole('button', { name: 'Seguir: su paquete' }).click();
  await expect(page.getByRole('alert')).toContainText(`Ya tenemos a ${d.conClases.nombre} con ese correo.`);
  await expect(page.getByLabel('Correo')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('button', { name: 'Seguir: su paquete' })).toBeDisabled();
});

test('ya es alumna y tiene clases: solo el lugar, sin cobrar, sin paquete en su fila; «Usa 1 clase…» y nunca «Le avisamos…» (2026-12-12)', async ({ page }) => {
  const d = datosAlumnas();
  await abrir(page);
  await buscar(page, d.conClases.nombre);
  await elegirA(page, d.conClases.nombre);
  await expect(page.getByRole('button', { name: 'Elige un lugar' })).toBeDisabled();
  await expect(page.getByLabel(/^Paso \d de \d$/)).toHaveCount(0);
  await expect(page.getByText(/· 12 clases|^12 clases$/)).toHaveCount(0); // no se le vende nada (I4)
  await libre(page).click();
  await expect(page.getByRole('button', { name: /^Reservar en el lugar \d$/ })).toBeEnabled();
  await expect(page.getByText(/^Usa (1 clase de su paquete; le quedar(á|án) \d+|la última clase de este paquete)\.$/)).toBeVisible();
  await expect(page.getByText(/Le avisamos/)).toHaveCount(0);
});

test('con la reserva todavía abierta tampoco dice que le avisamos (decidido por el usuario el 2026-12-12): «Usa 1 clase…», como Reservarle', async ({ page }) => {
  const d = datosAlumnas();
  await abrir(page, 'muestraReservar');
  await buscar(page, d.conClases.nombre);
  await elegirA(page, d.conClases.nombre);
  await expect(page.getByText(/^Usa (1 clase de su paquete; le quedar(á|án) \d+|la última clase de este paquete)\.$/)).toBeVisible();
  await expect(page.getByText(/Le avisamos/)).toHaveCount(0);
});

test('ya es alumna y no tiene clases: salta sus datos y va al paquete', async ({ page }) => {
  const d = datosAlumnas();
  await abrir(page);
  await buscar(page, d.sinClases.nombre);
  await elegirA(page, d.sinClases.nombre);
  await expect(page.getByRole('dialog', { name: '¿Con qué entra?' })).toBeVisible();
  await expect(page.getByLabel('Paso 1 de 3')).toBeVisible();
  await expect(page.getByText('Sin clases', { exact: true })).toBeVisible();
  await expect(doce(page)).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('button', { name: 'Seguir: su lugar' })).toBeEnabled();
  await page.getByRole('button', { name: 'Regresar' }).click(); // a buscar a otra
  await expect(page.getByRole('searchbox', { name: '¿Para quién?' })).toBeVisible();
});

test('al cambiar de alumna, cómo paga vuelve a empezar vacío (lo de la anterior no pasa a la siguiente)', async ({ page }, info) => {
  const d = datosAlumnas();
  await abrir(page);
  await buscar(page, d.sinClases.nombre);
  await elegirA(page, d.sinClases.nombre);
  await page.getByRole('button', { name: 'Seguir: su lugar' }).click();
  await libre(page).click();
  await page.getByRole('button', { name: 'Seguir: cómo paga' }).click();
  await forma(page, 'Efectivo').click();
  await expect(forma(page, 'Efectivo')).toHaveAttribute('aria-pressed', 'true');
  // Regresar hasta buscar a otra: del pago al lugar, al paquete y a buscar.
  await page.getByRole('button', { name: 'Regresar' }).click();
  await expect(page.getByRole('dialog', { name: '¿En qué lugar?' })).toBeVisible();
  await page.getByRole('button', { name: 'Regresar' }).click();
  await expect(page.getByRole('dialog', { name: '¿Con qué entra?' })).toBeVisible();
  await page.getByRole('button', { name: 'Regresar' }).click();
  await buscar(page, 'Zzyzx Nadie');
  await page.getByRole('button', { name: /Es una alumna nueva/ }).click();
  await escribirNueva(page, `llego-cambia-${info.project.name}-${Date.now()}@prueba.mx`);
  await page.getByRole('button', { name: 'Seguir: su paquete' }).click();
  await page.getByRole('button', { name: 'Seguir: su lugar' }).click();
  await libre(page).click();
  await page.getByRole('button', { name: 'Seguir: cómo paga' }).click();
  await expect(page.getByRole('dialog', { name: '¿Cómo paga Marisol?' })).toBeVisible();
  await expect(forma(page, 'Efectivo')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: 'Elige cómo paga' })).toBeDisabled();
});

test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });
  test('no ve la cortesía', async ({ page }) => {
    const d = datosAlumnas();
    await abrir(page);
    await buscar(page, d.sinClases.nombre);
    await elegirA(page, d.sinClases.nombre);
    // Ivonne ya tomó la muestra: sale apagada. El recomendado ya va elegido (I3).
    await expect(doce(page)).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('button', { name: 'Seguir: su lugar' }).click();
    await libre(page).click();
    await page.getByRole('button', { name: 'Seguir: cómo paga' }).click();
    await forma(page, 'Efectivo').waitFor();
    await expect(page.getByRole('button', { name: 'Es cortesía', exact: true })).toHaveCount(0);
  });
});

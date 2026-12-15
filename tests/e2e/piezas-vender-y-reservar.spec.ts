import { expect, test, type Page } from '@playwright/test';
import { datosAlumnas, DUENA, RECEPCION } from './helpers';

// «Vender y reservar» y «Es una alumna nueva» dentro de reservar, en su página del muestrario (tarea 14). Ninguna prueba
// aprieta el último botón de vender (no cambia la semilla): lo que se guarda se prueba dentro de Clases (tarea 15); la venta
// pendiente y cada respuesta, en `tests/alumnas-alta.test.ts` (`guardarVenderYReservar`).
test.use({ storageState: DUENA });

// La clase de las pruebas: una que todavía se puede reservar (I2), solo suya (`entradas.muestraReservar`, nadie la reserva).
const abrir = async (page: Page) => {
  await page.goto(`/panel/muestrario/vender-y-reservar?abierta=reservar&clase=${datosAlumnas().entradas.muestraReservar.id}`);
  await expect(page.getByRole('dialog', { name: 'Reservar por una alumna' })).toBeVisible();
};
const libre = (page: Page) => page.getByRole('dialog').locator('label:has(input[type="radio"]:not([disabled]))').first();
// Por su nombre: `getByRole('radio')` cuenta también los apagados (I3).
const doce = (page: Page) => page.getByRole('radio', { name: /^12 clases/ });
// Las formas son botones con `aria-pressed` dentro del grupo «Cómo paga» (tarea 3), no radios; los paquetes y los lugares, sí.
const forma = (page: Page, nombre: string) => page.getByRole('dialog').getByRole('group', { name: 'Cómo paga' }).getByRole('button', { name: new RegExp(`^${nombre}`) });
/** Hasta «Sin clases para este día»: reservar le falla sin guardar nada (`NoCreditError`); luego «Vender un paquete». */
const sinClases = async (page: Page) => {
  const { sinClases } = datosAlumnas();
  await abrir(page);
  await page.getByRole('searchbox', { name: '¿Para quién?' }).fill(sinClases.nombre);
  await page.getByRole('dialog').getByRole('button', { name: new RegExp(sinClases.nombre) }).first().click();
  await libre(page).click();
  await page.getByRole('button', { name: /^Reservar en el lugar \d$/ }).click();
  await expect(page.getByRole('heading', { name: 'Sin clases para este día' })).toBeVisible();
  // Sin «Elegir a otra alumna» (crítica 1, 2026-12-15): solo «Vender un paquete», con la ✕.
  await expect(page.getByRole('button', { name: 'Elegir a otra alumna' })).toHaveCount(0);
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Cerrar' })).toBeVisible();
  await page.getByRole('button', { name: 'Vender un paquete', exact: true }).click();
};

test('vender y reservar: tres pasos con sus puntitos; el lugar que ya eligió se queda; nunca «Vender paquete»', async ({ page }) => {
  await sinClases(page);
  await expect(page.getByRole('dialog', { name: /^¿Con qué entra \S+\?$/ })).toBeVisible();
  await expect(page.getByLabel('Paso 1 de 3')).toBeVisible();
  await expect(page.getByText('Sin clases', { exact: true })).toBeVisible();
  // Abre sin nada elegido (dibujo de lo apartado, parte 2, tarjeta 1): el botón apagado dice «Elige un paquete»; con
  // «Regresar» y la ✕ (D-69, punto 4; crítica 1, 2026-12-15). «El recomendado» conserva su estrella.
  await expect(page.getByRole('dialog').getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(doce(page)).toContainText('El recomendado');
  await expect(page.getByRole('button', { name: 'Elige un paquete' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Seguir: su lugar' })).toHaveCount(0);
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Cerrar' })).toBeVisible();
  await doce(page).click();
  await page.getByRole('button', { name: 'Seguir: su lugar' }).click();
  await expect(page.getByRole('dialog', { name: '¿En qué lugar?' })).toBeVisible();
  await expect(page.getByLabel('Paso 2 de 3')).toBeVisible();
  await expect(page.getByText('Sin clases · 12 clases', { exact: true })).toBeVisible();
  await expect(page.getByText(/Le avisamos/)).toHaveCount(0); // se quitó (decidido por el usuario el 2026-12-12)
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Cerrar' })).toBeVisible(); // con «Regresar» (D-69)
  await expect(page.getByRole('button', { name: 'Seguir: cómo paga' })).toBeEnabled(); // el que eligió en reservar
  await page.getByRole('button', { name: 'Seguir: cómo paga' }).click();
  await expect(page.getByRole('dialog', { name: /^¿Cómo paga \S+\?$/ })).toBeVisible();
  await expect(page.getByLabel('Paso 3 de 3')).toBeVisible();
  await expect(page.getByText(/ · lugar \d$/)).toBeVisible();
  await forma(page, 'Efectivo').click();
  await expect(forma(page, 'Efectivo')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: /^Ya pagó \$[\d,]+: vender y reservar$/ })).toBeEnabled();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Cerrar' })).toBeVisible(); // con «Regresar» (D-69)
  // Sin el reparto, tocar otra forma la cambia (crítica 1, 2026-12-15).
  await forma(page, 'Tarjeta').click();
  await expect(forma(page, 'Efectivo')).toHaveAttribute('aria-pressed', 'false');
  await forma(page, 'Efectivo').click();
  // «Diferentes formas de pago» prende el reparto: la cortesía se va (D-51) y tocar otra la suma.
  const reparto = page.getByRole('button', { name: 'Diferentes formas de pago' });
  await reparto.click();
  await expect(reparto).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Es cortesía', exact: true })).toHaveCount(0); // D-51
  await forma(page, 'Tarjeta').click();
  await expect(forma(page, 'Tarjeta')).toHaveAccessibleName(/segunda/);
  // Tocarla otra vez regresa a una sola forma: la primera que se tocó.
  await reparto.click();
  await expect(forma(page, 'Tarjeta')).toHaveAttribute('aria-pressed', 'false');
  await expect(forma(page, 'Efectivo')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Es cortesía', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Es cortesía: vender y reservar' })).toBeEnabled();
  await expect(page.getByText(/Vender paquete|Deshacer/)).toHaveCount(0);
  // «Regresar» del pago: el lugar, con el que tenía.
  await page.getByRole('button', { name: 'Regresar' }).click();
  await expect(page.getByRole('button', { name: 'Seguir: cómo paga' })).toBeEnabled();
});

/**
 * La clase se llena al cobrar, sin tocar la semilla: la venta y reserva llega al servidor con otra alumna (que no existe) y
 * su error se cambia por «Esta clase está llena.»; la clase que se vuelve a leer llega con sus lugares apartados.
 */
const llenarAlCobrar = async (page: Page, claseId: string) => {
  const ventas: string[] = [];
  await page.route('**/*', async (route) => {
    const r = route.request();
    const cuerpo = r.postData() ?? '';
    if (r.method() !== 'POST' || !r.headers()['next-action']) return route.fallback();
    if (cuerpo.includes('"llegada":false')) {
      ventas.push(/"ventaId":"([0-9a-f-]{36})"/.exec(cuerpo)?.[1] ?? '');
      const res = await route.fetch({ postData: cuerpo.replace(/"studentId":"[^"]*"/, '"studentId":"nadie"') });
      return route.fulfill({ response: res, body: (await res.text()).replace(/"message":"[^"]*"/, '"message":"Esta clase está llena."') });
    }
    if (cuerpo === `["${claseId}"]`) {
      const res = await route.fetch();
      return route.fulfill({ response: res, body: (await res.text()).replaceAll('"apartado":false', '"apartado":true') });
    }
    return route.fallback();
  });
  return ventas;
};

test('la clase se llena al cobrar: avisa con la ✕ y sin «Regresar»; «Venderle solo el paquete» vende sin reservar, con el mismo `ventaId`', async ({ page }) => {
  const { sinClases: ivonne, entradas } = datosAlumnas();
  await sinClases(page);
  await doce(page).click();
  await page.getByRole('button', { name: 'Seguir: su lugar' }).click();
  await page.getByRole('button', { name: 'Seguir: cómo paga' }).click();
  await forma(page, 'Efectivo').click();
  const ventas = await llenarAlCobrar(page, entradas.muestraReservar.id);
  await page.getByRole('button', { name: /^Ya pagó \$[\d,]+: vender y reservar$/ }).click();

  const llena = page.getByRole('dialog', { name: 'Esta clase ya está llena' });
  await expect(llena).toBeVisible();
  const pila = ivonne.nombre.split(' ')[0];
  await expect(llena.getByText(`A ${pila} no se le vendió nada.`)).toBeVisible();
  await expect(llena.getByText('Llena', { exact: true })).toBeVisible();
  await expect(llena.getByLabel(/^Paso \d de \d$/)).toHaveCount(0);
  await expect(llena.getByText('Sin clases', { exact: true })).toHaveCount(0);
  await expect(llena.getByRole('button', { name: 'Cerrar' })).toBeVisible();
  await expect(llena.getByRole('button', { name: 'Regresar' })).toHaveCount(0);
  await expect(llena.getByRole('button', { name: 'Ver las clases de este día' })).toBeVisible();

  await llena.getByRole('button', { name: 'Venderle solo el paquete' }).click();
  const paga = page.getByRole('dialog', { name: `¿Cómo paga ${pila}?` });
  await expect(paga).toBeVisible();
  await expect(paga.getByRole('button', { name: 'Cerrar' })).toBeVisible(); // con «Regresar» (D-69, punto 4; crítica 1)
  await expect(paga.getByText(/ · lugar \d$/)).toHaveCount(0); // no habla de un lugar: no reserva
  // Lo que se manda: la venta de la ficha, con el mismo `ventaId` y sin clase ni lugar. Se corta para no tocar la semilla.
  const vendidas: string[] = [];
  await page.route('**/*', async (route) => {
    const cuerpo = route.request().postData() ?? '';
    if (route.request().headers()['next-action'] && cuerpo.includes('"typeKey"')) {
      vendidas.push(cuerpo);
      return route.abort('internetdisconnected');
    }
    return route.fallback();
  });
  await paga.getByRole('button', { name: /^Ya pagó \$[\d,]+$/ }).click();
  await expect(paga.getByText('No se pudo guardar. Revisa tu internet y vuelve a intentar.')).toBeVisible();
  expect(vendidas).toHaveLength(1);
  expect(vendidas[0]).toContain(`"ventaId":"${ventas[0]}"`);
  expect(vendidas[0]).not.toMatch(/"classId"|"reformerId"|"llegada"/);
  // «Regresar» vuelve a la clase llena; «Ver las clases de este día» cierra la hoja y deja ese día a la vista en Clases (lo
  // apartado, parte 2, `vyr-llena`; decidido el 2026-12-12), no la lista del día dentro de la hoja.
  await paga.getByRole('button', { name: 'Regresar' }).click();
  await page.unroute('**/*');
  await page.getByRole('button', { name: 'Ver las clases de este día' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/panel/clases\\?dia=${entradas.muestraReservar.dia}$`));
});

test('«Regresar» del primer paso vuelve a reservar, sin cerrar la hoja', async ({ page }) => {
  await sinClases(page);
  await page.getByRole('button', { name: 'Regresar' }).click();
  await expect(page.getByRole('heading', { name: 'Sin clases para este día' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Vender un paquete', exact: true })).toBeVisible();
});

test('«Es una alumna nueva»: el alta dentro de reservar, y «Regresar» vuelve a buscar', async ({ page }) => {
  await abrir(page);
  await page.getByRole('searchbox', { name: '¿Para quién?' }).fill('Zzyzx Nadie');
  await page.getByRole('button', { name: /Es una alumna nueva/ }).click();
  await expect(page.getByRole('dialog', { name: '¿Quién es?' })).toBeVisible();
  await expect(page.getByLabel('Paso 1 de 3')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancelar' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Regresar' }).click();
  await expect(page.getByRole('searchbox', { name: '¿Para quién?' })).toBeVisible();
});

test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });
  test('no ve la cortesía', async ({ page }) => {
    await sinClases(page);
    // Ya tomó la muestra: sale apagada. Nada va elegido: se toca el de 12.
    await doce(page).click();
    await page.getByRole('button', { name: 'Seguir: su lugar' }).click();
    await page.getByRole('button', { name: 'Seguir: cómo paga' }).click();
    await expect(page.getByLabel('Paso 3 de 3')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Es cortesía', exact: true })).toHaveCount(0);
  });
});

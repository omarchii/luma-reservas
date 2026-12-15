import { expect, test, type Page } from '@playwright/test';
import { datosAlumnas, DUENA, enAlumnas, RECEPCION } from './helpers';

// Tres pruebas guardan (solo en `computadora`): nunca se repiten solas, que darían otra alumna.
test.describe.configure({ retries: 0 });
test.use({ storageState: DUENA });

const SOLO_PC = 'Gasta estado: solo en computadora (regla 4 de la tarea 5).';
// Abre la hoja con el botón de la lista. Sin `goto`: volver a abrirla en la misma página es lo que reusa la venta
// pendiente (vive en el `sessionStorage` de la pestaña, `pendientes.ts`).
const abrirOtraVez = async (page: Page) => {
  await page.getByRole('button', { name: 'Alumna nueva' }).click();
  await expect(page.getByRole('dialog', { name: 'Alumna nueva' })).toBeVisible();
};
const abrir = async (page: Page) => {
  await page.goto(enAlumnas({}));
  await abrirOtraVez(page);
};
const escribir = async (page: Page, d: { name: string; lastName: string; phone: string; email: string }) => {
  const h = page.getByRole('dialog');
  await h.getByLabel('Nombre').fill(d.name);
  await h.getByLabel('Apellido').fill(d.lastName);
  await h.getByLabel('Celular').fill(d.phone);
  await h.getByLabel('Correo').fill(d.email);
};
const nueva = (info: { project: { name: string } }, name = 'Marisol') => ({ name, lastName: 'Aké', phone: '998 111 2244', email: `alta-${info.project.name}-${Date.now()}@prueba.mx` });
// Un celular que nadie usa (ni la semilla ni otras pruebas): la prueba de la muestra lo escribe para verla encendida otra vez.
const CEL_MUESTRA_LIBRE = '998 111 3064';
// Las alumnas que enseña la lista (cada una, un renglón).
const filas = (page: Page) => page.locator('[data-vista="lista"]').getByRole('listitem');
// El aviso de la hoja (el de Next que anuncia la ruta también es `alert`).
const aviso = (page: Page) => page.getByRole('dialog').getByRole('alert');
// Las formas son botones con `aria-pressed` dentro del grupo «Cómo paga» (tarea 3), no radios; los paquetes, sí.
const forma = (page: Page, nombre: string) => page.getByRole('dialog').getByRole('group', { name: 'Cómo paga' }).getByRole('button', { name: new RegExp(`^${nombre}`) });
const monto = (page: Page, como: string) => page.getByRole('dialog').getByRole('textbox', { name: `Cuánto paga ${como}` });
const DOCE = { nombre: '12 clases', pesos: 2100 }; // la semilla, sin cambiar (notas de las tareas 3 y 4)
const doce = (page: Page) => page.getByRole('dialog').getByRole('radio', { name: new RegExp(`^${DOCE.nombre}`) });
// El cuerpo de la acción del alta lleva `altaId` (como la prueba de la 4 busca `ventaId`).
const esAlta = (cuerpo: string | null) => (cuerpo ?? '').includes('"altaId"');
/** Cuenta los envíos de la acción del alta. */
function contarAltas(page: Page) {
  const altas: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.headers()['next-action'] && esAlta(r.postData())) altas.push(r.postData() ?? '');
  });
  return altas;
}
/** La primera alta llega al servidor y su respuesta se pierde; las que siguen pasan. Devuelve los `ventaId` que salieron. */
async function cortarLaPrimera(page: Page) {
  const ventas: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.headers()['next-action'] && esAlta(r.postData())) ventas.push(/"ventaId":"([0-9a-f-]{36})"/.exec(r.postData()!)?.[1] ?? '');
  });
  let cortar = true;
  await page.route('**/*', async (route) => {
    if (cortar && route.request().method() === 'POST' && esAlta(route.request().postData())) {
      cortar = false;
      await route.fetch();
      await route.abort('internetdisconnected');
      return;
    }
    await route.continue();
  });
  return ventas;
}
const hastaElPago = async (page: Page, d: ReturnType<typeof nueva>) => {
  await escribir(page, d);
  await page.getByRole('button', { name: 'Seguir: su paquete' }).click();
  await page.getByRole('button', { name: 'Seguir: cómo paga' }).click(); // el recomendado ya va elegido
  await forma(page, 'Efectivo').click();
};

test('sin paquete: nada se guarda hasta «Sin paquete por ahora»; luego, su ficha', async ({ page }, info) => {
  test.skip(info.project.name !== 'computadora', SOLO_PC);
  await abrir(page);
  const altas = contarAltas(page);
  const d = nueva(info);
  await escribir(page, d);
  await page.getByRole('button', { name: 'Seguir: su paquete' }).click();
  await expect(page.getByRole('dialog', { name: '¿Con qué empieza Marisol?' })).toBeVisible();
  // El botón que se tocó ya no está: el foco va al título del paso nuevo.
  await expect(page.getByRole('heading', { name: '¿Con qué empieza Marisol?' })).toBeFocused();
  await page.getByRole('button', { name: 'Sin paquete por ahora' }).dblclick(); // el doble toque: una sola alumna
  await expect(page.getByText('Listo. Marisol ya es alumna.')).toBeVisible();
  expect(altas).toHaveLength(1); // un solo envío (el `useRef` frena el segundo antes de que el botón se apague)
  await expect(page).toHaveURL(/alumna=/);
  await page.goto(enAlumnas({ q: d.email }));
  await expect(filas(page)).toHaveCount(1);
});

test('con paquete y dos formas: el botón se enciende solo cuando cuadra', async ({ page }, info) => {
  test.skip(info.project.name !== 'computadora', SOLO_PC);
  await abrir(page);
  await escribir(page, nueva(info, 'Ximena'));
  await page.getByRole('button', { name: 'Seguir: su paquete' }).click();
  // Abre con el recomendado ya elegido (como la 4 y el dibujo; 7e): se puede seguir sin tocar nada.
  await expect(doce(page)).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('button', { name: 'Seguir: cómo paga' })).toBeEnabled();
  await page.getByRole('button', { name: 'Seguir: cómo paga' }).click();
  await expect(page.getByText(/^Vence el \S+ \d{1,2} de \S+$/)).toBeVisible(); // la boleta (`venceEl`, el día que guarda el servidor)
  await forma(page, 'Efectivo').click();
  await expect(forma(page, 'Efectivo')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Ya pagó $2,100: darla de alta' })).toBeEnabled();
  // Para repartir, antes «Diferentes formas de pago» (crítica 1, 2026-12-15).
  await page.getByRole('button', { name: 'Diferentes formas de pago' }).click();
  await forma(page, 'Tarjeta').click();
  await expect(page.getByRole('status').filter({ hasText: 'Escribe el primer monto' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Falta escribir un monto' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Es cortesía', exact: true })).toHaveCount(0); // D-51
  await monto(page, 'en efectivo').fill(String(DOCE.pesos + 100)); // sobra
  await expect(page.getByRole('button', { name: /^Sobran \$100/ })).toBeDisabled();
  await monto(page, 'en efectivo').fill(String(DOCE.pesos / 2));
  await expect(page.getByRole('status').filter({ hasText: 'Cuadra' })).toBeVisible();
  await page.getByRole('button', { name: /: darla de alta$/ }).click();
  await expect(page.getByText('Listo. Ximena ya es alumna.')).toBeVisible();
  await expect(page).toHaveURL(/alumna=/);
});

test('la red se cae, se cierra la hoja y se vuelve a abrir: con su correo, «Ya tenemos a…»; con otro, la misma venta y «Esta venta ya había quedado guardada.» (B1)', async ({ page }, info) => {
  test.skip(info.project.name !== 'computadora', SOLO_PC);
  const d = nueva(info, 'Valeria');
  const otro = `otro-${d.email}`;
  await abrir(page);
  const ventas = await cortarLaPrimera(page);
  await hastaElPago(page, d);
  await page.getByRole('button', { name: /: darla de alta$/ }).click();
  await expect(aviso(page)).toHaveText('No se pudo dar de alta. Revisa tu internet y vuelve a intentar.');
  await page.keyboard.press('Escape'); // se cierra sin reintentar: la lista se vuelve a leer
  await expect(page.getByRole('dialog')).toBeHidden();
  // Con el mismo correo: la primera sí quedó y la hoja no deja seguir.
  await abrirOtraVez(page);
  await escribir(page, d);
  await page.getByRole('button', { name: 'Seguir: su paquete' }).click();
  await expect(aviso(page)).toContainText('Ya tenemos a Valeria Aké con ese correo.');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  // Con el correo corregido: los ids de la que quedó en duda. Sin ellos saldría otra alumna con otra venta.
  await abrirOtraVez(page);
  await hastaElPago(page, { ...d, email: otro });
  await page.getByRole('button', { name: /: darla de alta$/ }).click();
  await expect(page.getByText('Esta venta ya había quedado guardada.')).toBeVisible();
  await expect(page.getByText(/Vender paquete»/)).toHaveCount(0); // nunca el texto del servidor (respuesta 2)
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(ventas).toHaveLength(2);
  expect(ventas[1]).toBe(ventas[0]);
  await page.unroute('**/*');
  await page.goto(enAlumnas({ q: otro }));
  await expect(filas(page)).toHaveCount(0);
  await page.goto(enAlumnas({ q: d.email }));
  await expect(filas(page)).toHaveCount(1);
});

test('cortesía: Gerencia la ve con una forma y no con dos; el botón dice «Es cortesía: darla de alta»', async ({ page }, info) => {
  await abrir(page);
  await escribir(page, nueva(info, 'Paola'));
  await page.getByRole('button', { name: 'Seguir: su paquete' }).click();
  await doce(page).click();
  await page.getByRole('button', { name: 'Seguir: cómo paga' }).click();
  await forma(page, 'Efectivo').click();
  await page.getByRole('button', { name: 'Es cortesía', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Es cortesía: darla de alta' })).toBeEnabled();
  await expect(page.getByText('Queda anotado que fue cortesía y que la diste tú.')).toBeVisible();
});

test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });
  test('no ve la cortesía', async ({ page }, info) => {
    await abrir(page);
    await escribir(page, nueva(info, 'Lucía'));
    await page.getByRole('button', { name: 'Seguir: su paquete' }).click();
    // El recomendado ya va elegido; sin `.first()` sobre los radios, que cuenta también los apagados (I3).
    await expect(doce(page)).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('button', { name: 'Seguir: cómo paga' }).click();
    await expect(page.getByRole('button', { name: 'Es cortesía', exact: true })).toHaveCount(0);
  });
});

test('el correo de otra alumna: lo dice antes de seguir y ofrece su ficha, sin perder la lista', async ({ page }, info) => {
  const { conClases } = datosAlumnas();
  await abrir(page);
  await escribir(page, { ...nueva(info), email: conClases.email });
  await page.getByRole('button', { name: 'Seguir: su paquete' }).click();
  await expect(aviso(page)).toContainText(`Ya tenemos a ${conClases.nombre} con ese correo.`);
  await expect(page.getByRole('link', { name: 'Abrir su ficha' })).toHaveAttribute('href', `/panel/alumnas?alumna=${conClases.id}`);
  await expect(page.getByRole('button', { name: 'Seguir: su paquete' })).toBeDisabled();
  await expect(page.getByText('Lo de salud y los términos los contesta ella.')).toHaveCount(0); // D-54
  await page.getByRole('link', { name: 'Abrir su ficha' }).click(); // con `abrirFicha` (M13)
  await expect(page).toHaveURL(new RegExp(`alumna=${conClases.id}`));
  await expect(page.getByRole('dialog', { name: 'Alumna nueva' })).toBeHidden();
});

test('la muestra con el celular de otra cuenta: regresa al paquete con la muestra apagada, sin perder lo escrito (M8)', async ({ page }, info) => {
  const { celularConMuestra } = datosAlumnas();
  await abrir(page);
  await escribir(page, { ...nueva(info, 'Renata'), phone: celularConMuestra.celular });
  await page.getByRole('button', { name: 'Seguir: su paquete' }).click();
  await page.getByRole('dialog').getByRole('radio', { name: /muestra/i }).click();
  await page.getByRole('button', { name: 'Seguir: cómo paga' }).click();
  await forma(page, 'Efectivo').click();
  await page.getByRole('button', { name: /: darla de alta$/ }).click(); // el servidor la rechaza sin guardar nada
  await expect(page.getByRole('dialog', { name: '¿Con qué empieza Renata?' })).toBeVisible();
  await expect(aviso(page)).toContainText(celularConMuestra.nombre);
  await expect(page.getByRole('dialog').getByRole('radio', { name: /muestra/i })).toBeDisabled();
  await doce(page).click();
  await page.getByRole('button', { name: 'Seguir: cómo paga' }).click();
  await expect(forma(page, 'Efectivo')).toHaveAttribute('aria-pressed', 'true');
  // «Regresar» y la ✕ (D-69; crítica 1, 2026-12-15).
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Cerrar', exact: true })).toBeVisible();
  // Con otro celular, la muestra vuelve a encenderse: la apagada era la de aquel celular.
  await page.getByRole('button', { name: 'Regresar' }).click();
  await page.getByRole('button', { name: 'Regresar' }).click();
  await page.getByRole('dialog').getByLabel('Celular').fill(CEL_MUESTRA_LIBRE);
  await page.getByRole('button', { name: 'Seguir: su paquete' }).click();
  await expect(page.getByRole('dialog').getByRole('radio', { name: /muestra/i })).toBeEnabled();
});

test('si leer el correo falla, se deja seguir; el servidor dice que ya es de otra y la hoja regresa a sus datos con lo escrito', async ({ page }, info) => {
  const { conClases } = datosAlumnas();
  await abrir(page);
  // Solo la lectura del correo se cae (su cuerpo lleva el correo y no el `altaId`).
  await page.route('**/*', async (route) => {
    const r = route.request();
    const cuerpo = r.postData() ?? '';
    if (r.method() === 'POST' && r.headers()['next-action'] && cuerpo.includes(conClases.email) && !esAlta(cuerpo)) return route.abort('internetdisconnected');
    return route.continue();
  });
  const d = { ...nueva(info, 'Sofía'), email: conClases.email };
  await escribir(page, d);
  await page.getByRole('button', { name: 'Seguir: su paquete' }).click();
  await expect(page.getByRole('dialog', { name: '¿Con qué empieza Sofía?' })).toBeVisible();
  await page.getByRole('button', { name: 'Sin paquete por ahora' }).click(); // el servidor la rechaza sin guardar nada
  const h = page.getByRole('dialog', { name: 'Alumna nueva' });
  await expect(h).toBeVisible();
  await expect(h.getByText('Ese correo ya es de otra alumna.')).toBeVisible();
  await expect(h.getByLabel('Correo')).toHaveAttribute('aria-invalid', 'true');
  await expect(h.getByLabel('Nombre')).toHaveValue('Sofía');
  await expect(h.getByLabel('Apellido')).toHaveValue(d.lastName);
  await expect(h.getByLabel('Correo')).toHaveValue(conClases.email);
  await expect(h.getByText('Lo de salud y los términos los contesta ella.')).toHaveCount(0); // D-54
});

import { expect, test, type Locator, type Page } from '@playwright/test';
import { DUENA, RECEPCION, datosAlumnas, enAlumnas, revisarAccesibilidad, visit } from './helpers';

type Alumna = { id: string; name: string };
const LISTO = (nombre: string, que: string) => new RegExp(`^Listo\\. ${nombre} tiene ${que}, hasta el \\d{1,2} \\w{3}\\.$`);
const SOLO_PC = 'Guarda una venta: una sola vez por base';

async function abrirVender(page: Page, a: Alumna): Promise<Locator> {
  await visit(page, enAlumnas({ alumna: a.id }));
  await page.getByRole('button', { name: 'Vender paquete' }).click();
  const hoja = page.getByRole('dialog');
  await expect(hoja.getByRole('heading', { name: `Venderle un paquete a ${a.name}` })).toBeVisible();
  return hoja;
}
async function alPago(hoja: Locator, paquete: string, nombre: string) {
  await hoja.getByRole('radio', { name: new RegExp(`^${paquete}`) }).click();
  await hoja.getByRole('button', { name: 'Seguir: cómo paga' }).click();
  await expect(hoja.getByRole('heading', { name: `¿Cómo paga ${nombre}?` })).toBeVisible();
}
const forma = (hoja: Locator, nombre: string) => hoja.getByRole('group', { name: 'Cómo paga' }).getByRole('button', { name: new RegExp(`^${nombre}`) });
const monto = (hoja: Locator, como: string) => hoja.getByRole('textbox', { name: `Cuánto paga ${como}` });
const esVenta = (cuerpo: string | null) => (cuerpo ?? '').includes('"ventaId"');

test.describe('vender desde la ficha · Gerencia', () => {
  test.use({ storageState: DUENA });

  test('con una forma; la ficha se vuelve a leer sola', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', SOLO_PC);
    const a = datosAlumnas().vender.una;
    const hoja = await abrirVender(page, a);
    await expect(hoja.getByText('Hoy no le quedan clases.')).toBeVisible();
    await alPago(hoja, '12 clases', a.name);
    await expect(hoja.getByRole('button', { name: 'Elige cómo paga' })).toBeDisabled();
    await forma(hoja, 'Efectivo').click();
    await expect(forma(hoja, 'Efectivo')).toHaveAttribute('aria-pressed', 'true');
    await expect(hoja.getByText('Recibe los $2,100 en efectivo.')).toBeVisible();
    await revisarAccesibilidad(page);
    await hoja.getByRole('button', { name: 'Ya pagó $2,100' }).click();
    const listo = page.getByText(LISTO(a.name, '12 clases'));
    await expect(listo).toBeVisible();
    // El «Listo» dice el mismo día que la ficha (el que guarda el servidor; revisión aparte, I2).
    const hasta = /hasta el (.+)\.$/.exec((await listo.textContent()) ?? '')?.[1];
    expect(hasta).toBeTruthy();
    await expect(hoja).toBeHidden();
    // Sin volver a cargar: la acción llamó revalidatePath y la ficha ya trae el paquete.
    await page.getByRole('button', { name: 'Vender paquete' }).click();
    await expect(page.getByRole('dialog').getByText(`Le quedan 12 clases, hasta el ${hasta}.`, { exact: true })).toBeVisible();
  });

  test('con dos formas: el primer monto, la otra se pone sola y el foco no se pierde', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', SOLO_PC);
    const a = datosAlumnas().vender.dos;
    const hoja = await abrirVender(page, a);
    await alPago(hoja, '12 clases', a.name);
    await forma(hoja, 'Efectivo').click();
    // Para repartir, antes «Diferentes formas de pago» (crítica 1, 2026-12-15).
    await hoja.getByRole('button', { name: 'Diferentes formas de pago' }).click();
    await forma(hoja, 'Tarjeta').click();
    await expect(forma(hoja, 'Tarjeta')).toHaveAccessibleName(/segunda/);
    await expect(hoja.getByRole('status')).toHaveText('Escribe el primer monto; el otro se pone solo.');
    await expect(hoja.getByRole('button', { name: 'Falta escribir un monto' })).toBeDisabled();
    await expect(hoja.getByText('Es cortesía', { exact: true })).toHaveCount(0); // D-51
    const ef = monto(hoja, 'en efectivo');
    await ef.click();
    await ef.pressSequentially('1000');
    await expect(ef).toBeFocused();
    await expect(ef).toHaveValue('1,000');
    const tar = monto(hoja, 'con tarjeta');
    await expect(tar).toHaveValue('1,100');
    await expect(hoja.getByText('Se pone solo')).toBeVisible();
    await expect(hoja.getByRole('status')).toHaveText('Cuadra: los montos suman $2,100.');
    // Escrita a mano ya no se pone sola; borrada, vuelve a ponerse sola.
    await tar.fill('1000');
    await expect(hoja.getByRole('status')).toHaveText('Faltan $100 para completar los $2,100.');
    await expect(hoja.getByRole('button', { name: 'Faltan $100' })).toBeDisabled();
    await tar.fill('');
    await expect(tar).toHaveValue('1,100');
    await revisarAccesibilidad(page);
    await hoja.getByRole('button', { name: 'Ya pagó $2,100' }).click();
    await expect(page.getByText(LISTO(a.name, '12 clases'))).toBeVisible();
  });

  test('cortesía: en lugar de las formas, en $0', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', SOLO_PC);
    const a = datosAlumnas().vender.cortesia;
    const hoja = await abrirVender(page, a);
    await alPago(hoja, '12 clases', a.name);
    await forma(hoja, 'Efectivo').click();
    const liga = hoja.getByRole('button', { name: 'Es cortesía', exact: true });
    await liga.click();
    await expect(liga).toHaveAttribute('aria-pressed', 'true');
    await expect(hoja.getByText('$0', { exact: true })).toBeVisible();
    await expect(hoja.getByText('Queda anotado que fue cortesía y que la diste tú.')).toBeVisible();
    await hoja.getByRole('button', { name: 'Es cortesía: dárselo' }).click();
    await expect(page.getByText(LISTO(a.name, '12 clases'))).toBeVisible();
  });

  test('el precio cambia a mitad: se ve el nuevo y los montos se quedan', async ({ page, context }, info) => {
    test.skip(info.project.name !== 'computadora', SOLO_PC);
    const a = datosAlumnas().vender.precio;
    const hoja = await abrirVender(page, a);
    await alPago(hoja, '16 clases', a.name);
    await forma(hoja, 'Efectivo').click();
    // Para repartir, antes «Diferentes formas de pago» (crítica 1, 2026-12-15).
    await hoja.getByRole('button', { name: 'Diferentes formas de pago' }).click();
    await forma(hoja, 'Tarjeta').click();
    await monto(hoja, 'en efectivo').pressSequentially('1000');
    await expect(monto(hoja, 'con tarjeta')).toHaveValue('1,650');
    const otra = await context.newPage();
    try {
      await visit(otra, '/panel/muestrario/precio');
      await otra.getByRole('button', { name: 'Subir el precio de 16 clases' }).click();
      await expect(otra.getByRole('status')).toHaveText('Ahora cuesta $2,750');
      await hoja.getByRole('button', { name: 'Ya pagó $2,650' }).click();
      await expect(hoja.getByRole('alert')).toHaveText('El precio de ese paquete cambió. Revísalo antes de cobrar.');
      await expect(hoja.getByText('$2,750', { exact: true })).toBeVisible();
      await expect(monto(hoja, 'en efectivo')).toHaveValue('1,000');
      await expect(monto(hoja, 'con tarjeta')).toHaveValue('1,750');
      await expect(hoja.getByRole('status')).toHaveText('Cuadra: los montos suman $2,750.');
      await hoja.getByRole('button', { name: 'Ya pagó $2,750' }).click();
      await expect(page.getByText(LISTO(a.name, '16 clases'))).toBeVisible();
    } finally {
      await otra.getByRole('button', { name: 'Regresar el precio de 16 clases' }).click();
      await expect(otra.getByRole('status')).toHaveText('Ahora cuesta $2,650');
      await otra.close();
    }
  });

  test('un doble toque manda una venta; con la red caída, el reintento y la hoja que se vuelve a abrir llevan el mismo ventaId: una sola venta', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', SOLO_PC);
    const NO_SE_GUARDO = 'No se pudo guardar. Revisa tu internet y vuelve a intentar.';
    const a = datosAlumnas().vender.doble;
    const hoja = await abrirVender(page, a);
    await alPago(hoja, '12 clases', a.name);
    await forma(hoja, 'Efectivo').click();
    const ventas: string[] = [];
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.headers()['next-action'] && esVenta(r.postData())) ventas.push(/"ventaId":"([0-9a-f-]{36})"/.exec(r.postData()!)?.[1] ?? '');
    });
    // Las dos primeras llegan al servidor y su respuesta se pierde; la primera, además, se queda en el aire mientras se mira la hoja.
    let liberar!: () => void;
    const detenida = new Promise<void>((r) => {
      liberar = r;
    });
    let cortadas = 0;
    await page.route('**/*', async (route) => {
      const r = route.request();
      if (cortadas < 2 && r.method() === 'POST' && esVenta(r.postData())) {
        const cual = ++cortadas;
        await route.fetch();
        if (cual === 1) await detenida;
        await route.abort('internetdisconnected');
        return;
      }
      await route.continue();
    });
    // «¿Cómo paga …?» trae «Regresar» y la ✕ (D-69; crítica 1, 2026-12-15).
    await expect(hoja.getByRole('button', { name: 'Cerrar', exact: true })).toBeVisible();
    await hoja.getByRole('button', { name: 'Ya pagó $2,100' }).dblclick();
    // Mientras guarda: «Un momento…», sin «Regresar», y ni las formas ni la cortesía se pueden cambiar (revisión aparte, B1).
    await expect(hoja.getByRole('button', { name: 'Un momento…' })).toBeVisible();
    await expect(forma(hoja, 'Efectivo')).toBeDisabled();
    await expect(forma(hoja, 'Tarjeta')).toBeDisabled();
    await expect(hoja.getByRole('button', { name: 'Es cortesía', exact: true })).toBeDisabled();
    await expect(hoja.getByRole('button', { name: 'Regresar' })).toHaveCount(0);
    await expect(hoja.getByRole('button', { name: 'Cerrar', exact: true })).toHaveCount(0);
    liberar();
    await expect(hoja.getByRole('alert')).toHaveText(NO_SE_GUARDO);
    // Con error, las ligas se quedan: son controles, no apoyo (crítica 1, 2026-12-15).
    await expect(hoja.getByRole('button', { name: 'Es cortesía', exact: true })).toBeEnabled();
    await expect(hoja.getByRole('button', { name: 'Diferentes formas de pago', exact: true })).toBeEnabled();
    expect(ventas).toHaveLength(1);
    await expect(forma(hoja, 'Efectivo')).toHaveAttribute('aria-pressed', 'true');
    await expect(forma(hoja, 'Efectivo')).toBeEnabled();
    // El reintento en la misma hoja lleva el mismo ventaId (y su respuesta también se pierde).
    await hoja.getByRole('button', { name: 'Ya pagó $2,100' }).click();
    await expect.poll(() => ventas.length).toBe(2);
    await expect(hoja.getByRole('alert')).toHaveText(NO_SE_GUARDO);
    expect(ventas[1]).toBe(ventas[0]);
    // Cerrar y volver a abrir, sin recargar: la ficha se volvió a leer (la venta sí quedó) y la hoja trae la venta pendiente.
    await page.keyboard.press('Escape');
    await expect(hoja).toBeHidden();
    await page.getByRole('button', { name: 'Vender paquete' }).click();
    await expect(hoja.getByText(/^Le quedan 12 clases, hasta el /)).toBeVisible();
    await alPago(hoja, '12 clases', a.name);
    // Con otra forma de pago, el servidor ve otra venta con el mismo id (`VENTA_REPETIDA`): no vende otra ni cambia la forma. La
    // hoja se queda y dice con cuál quedó (caso 15 del dinero, opción A, aprobada el 2026-12-12), con la ✕ y sin botón.
    await forma(hoja, 'Tarjeta').click();
    await hoja.getByRole('button', { name: 'Ya pagó $2,100' }).click();
    await expect(hoja.getByRole('heading', { name: 'Quedó guardada en efectivo' })).toBeVisible();
    await expect(hoja.getByText('El cambio a tarjeta no se guardó. Si pagó así, avísale a Gerencia.')).toBeVisible();
    await expect(hoja.getByText('$2,100')).toBeVisible();
    await expect(hoja.locator('button', { hasText: /\S/ })).toHaveCount(0); // sin botón con texto: solo la ✕
    await expect(hoja.getByRole('button', { name: 'Cerrar' })).toBeVisible();
    await expect(page.getByText('No pudimos guardar esta venta. Vuelve a abrir «Vender paquete».')).toHaveCount(0);
    await hoja.getByRole('button', { name: 'Cerrar' }).click();
    await expect(hoja).toBeHidden();
    expect(ventas).toHaveLength(3);
    expect(new Set(ventas).size).toBe(1); // un solo ventaId: una sola venta (`unaSolaVez`; tests/equipo-ventas.test.ts)
    await page.unroute('**/*');
  });

  test('la muestra ya tomada (por ella o por otra cuenta con su celular) sale apagada', async ({ page }) => {
    const d = datosAlumnas().vender;
    for (const a of [d.muestraTomada, d.muestraOtraCuenta]) {
      const hoja = await abrirVender(page, a);
      const m = hoja.getByRole('radio', { name: /^Clase muestra/ });
      await expect(m).toBeDisabled();
      await expect(m).toContainText('Ya la tomó');
      // Sin «No, todavía no»: sale con la ✕ (D-69; crítica 1, 2026-12-15).
      await expect(hoja.getByRole('button', { name: 'No, todavía no' })).toHaveCount(0);
      await hoja.getByRole('button', { name: 'Cerrar', exact: true }).click();
      await expect(hoja).toBeHidden();
    }
  });

  test('la muestra que otra persona vende mientras tanto: regresa al paquete, apagada', async ({ page, context }, info) => {
    test.skip(info.project.name !== 'computadora', SOLO_PC);
    const a = datosAlumnas().vender.carrera;
    const hoja = await abrirVender(page, a);
    await alPago(hoja, 'Clase muestra', a.name);
    await forma(hoja, 'Efectivo').click();
    const otra = await context.newPage();
    const suya = await abrirVender(otra, a);
    await alPago(suya, 'Clase muestra', a.name);
    await forma(suya, 'Tarjeta').click();
    await suya.getByRole('button', { name: 'Ya pagó $150' }).click();
    await expect(otra.getByText(LISTO(a.name, 'clase muestra'))).toBeVisible();
    await otra.close();
    await hoja.getByRole('button', { name: 'Ya pagó $150' }).click();
    await expect(hoja.getByRole('heading', { name: `Venderle un paquete a ${a.name}` })).toBeVisible();
    // El de `grantPackageTx` (packages.ts:34) o el del celular (`muestraOtraCuenta`; sin `alumnas.ver`, `MUESTRA_YA_USADA`): todos regresan al paquete.
    await expect(hoja.getByRole('alert')).toHaveText(/^La clase muestra es una sola vez\.$|^Ya tomó la clase muestra con otra cuenta|^La clase muestra ya se usó con este celular\.$/);
    await expect(hoja.getByRole('radio', { name: /^Clase muestra/ })).toBeDisabled();
  });
});

test.describe('vender desde la ficha · Recepción', () => {
  test.use({ storageState: RECEPCION });

  test('sin `paquetes.cortesia` nunca sale la cortesía; al regresar, lo elegido se queda', async ({ page }) => {
    const a = datosAlumnas().vender.recepcion;
    const hoja = await abrirVender(page, a);
    await alPago(hoja, '12 clases', a.name);
    await expect(hoja.getByText('Es cortesía', { exact: true })).toHaveCount(0);
    await forma(hoja, 'Efectivo').click();
    await expect(hoja.getByText('Es cortesía', { exact: true })).toHaveCount(0);
    await expect(hoja.getByRole('button', { name: 'Ya pagó $2,100' })).toBeEnabled();
    await hoja.getByRole('button', { name: 'Regresar' }).click();
    await expect(hoja.getByRole('radio', { name: /^12 clases/ })).toHaveAttribute('aria-checked', 'true');
  });
});

/** Lo apartado, grupo G (dibujo aprobado el 2026-12-12), en el muestrario de vender: solo miran, no guardan. */
test.describe('lo apartado, G', () => {
  test.use({ storageState: DUENA });

  test('sin paquetes a la venta: la hoja solo avisa, con la ✕ y sin botones', async ({ page }) => {
    const a = datosAlumnas().vender.capturas;
    await visit(page, `/panel/muestrario/vender?alumna=${a.id}&sinPaquetes=1`);
    await page.getByRole('button', { name: 'Vender paquete' }).click();
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('heading', { name: 'No hay paquetes a la venta' })).toBeVisible();
    await expect(hoja.getByText('Se ponen a la venta en Ajustes, en Paquetes.')).toBeVisible();
    await expect(hoja.getByRole('button', { name: /Seguir/ })).toHaveCount(0);
    await expect(hoja.getByRole('button', { name: 'No, todavía no' })).toHaveCount(0);
    await hoja.getByRole('button', { name: 'Cerrar' }).click();
    await expect(hoja).toBeHidden();
  });

  test('«Ir a Paquetes» lleva a Paquetes', async ({ page }) => {
    await visit(page, '/panel/muestrario/paquete');
    const liga = page.getByRole('region', { name: 'Sin paquetes, con la liga' }).getByRole('link', { name: 'Ir a Paquetes' });
    await expect(liga).toHaveAttribute('href', '/panel/ajustes/paquetes');
  });

  test('solo cortesía: dos pasos, «Darle un paquete a …» y «¿Dárselo de cortesía?» con el $0', async ({ page }) => {
    const a = datosAlumnas().vender.capturas;
    await visit(page, `/panel/muestrario/vender?alumna=${a.id}&soloCortesia=1`);
    await page.getByRole('button', { name: 'Vender paquete' }).click();
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('heading', { name: `Darle un paquete a ${a.name}` })).toBeVisible();
    await hoja.getByRole('radio', { name: /^12 clases/ }).click();
    await hoja.getByRole('button', { name: 'Seguir', exact: true }).click();
    await expect(hoja.getByRole('heading', { name: '¿Dárselo de cortesía?' })).toBeVisible();
    await expect(hoja.getByText('$0')).toBeVisible();
    await expect(hoja.getByRole('group', { name: 'Cómo paga' })).toHaveCount(0);
    await expect(hoja.getByText('Queda anotado que fue cortesía y que la diste tú.')).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Es cortesía: dárselo' })).toBeEnabled();
    await hoja.getByRole('button', { name: 'Regresar' }).click();
    await expect(hoja.getByRole('heading', { name: `Darle un paquete a ${a.name}` })).toBeVisible();
  });
});

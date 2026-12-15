import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, CODIGO, alumnaLista, correoDe, esComputadora, visit } from './alumna-helpers';
import { avisoQuieto, avisoSuelto, fotoFija } from './capturas-comun';

// Capturas de Mis datos, cambiar el correo y Tu salud (2f), para compararlas con el dibujo (`_local-2f-pantallas.html`, grupos A, B y C):
// a 390 px y a 1280 px, con la letra a tamaño real (deviceScaleFactor 1), como saca las del dibujo `ver-2f.cjs`.
// Solo con CAPTURAS=1. Quedan en fidelidad/alumna/ (no va a git).
//
// `... playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora capturas-2f`
// Lo que cambia datos lo hace una alumna nueva por ancho (`capturas`): Sofía solo se mira (y pide un código que no confirma).
// Cada captura sale con fotoFija (capturas-comun.ts), como la red de la base compartida (pnpm red alumna): sin animaciones
// y sin reloj. Las horas, las fechas, «hace N min», las cuentas regresivas (también su aro) y el saludo se escriben fijos en
// la imagen («12:00», «7 de diciembre», «1 h 30 min»):
// al compararla con el dibujo, esas letras no son las de la app.
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
// El servidor de desarrollo compila cada pantalla la primera vez que se abre.
test.setTimeout(180_000);
test.use({ deviceScaleFactor: 1 });

/** 1280 en computadora (el ancho del dibujo); el celular ya es de 390. */
async function anchoDelDibujo(page: Page) {
  if (esComputadora(page)) await page.setViewportSize({ width: 1280, height: 800 });
}

/** `abajo`: además, otra captura con la página hasta abajo (`-abajo`), para lo que no cabe en la pantalla del celular. */
async function foto(page: Page, nombre: string, abajo = false) {
  // El cursor a una orilla: si se queda sobre un botón, sale con su color de «al pasar el cursor».
  await page.mouse.move(0, 0);
  // A que terminen las entradas (la hoja que sube, la ventana, el aviso que baja).
  await page.waitForTimeout(1200);
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished.catch(() => undefined))));
  const ancho = esComputadora(page) ? 'computadora' : 'celular';
  await fotoFija(page, `fidelidad/alumna/${ancho}/2f-${nombre}.png`);
  if (abajo) {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(300);
    await fotoFija(page, `fidelidad/alumna/${ancho}/2f-${nombre}-abajo.png`);
    await page.evaluate(() => window.scrollTo(0, 0));
  }
  const hoja = page.getByRole('dialog');
  const baja = (await hoja.count()) ? await hoja.first().evaluate((el) => el.scrollHeight - el.clientHeight) : 0;
  if (baja > 2) console.log(`${ancho} · ${nombre}: hay que bajar ${baja} px`);
}

test.describe('con Sofía', () => {
  test.use({ storageState: ALUMNA });

  test('Mis datos y sus hojas', async ({ page }) => {
    await anchoDelDibujo(page);
    await visit(page, '/cuenta/datos');
    await foto(page, 'datos');
    for (const [boton, nombre] of [
      ['Cambiar nombre y apellido', 'hoja-nombre'],
      ['Cambiar celular', 'hoja-celular'],
      ['Cambiar cumpleaños', 'hoja-cumple'],
    ] as const) {
      await page.getByRole('button', { name: boton }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await foto(page, nombre);
      await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }

    // El correo: el primer paso vacío, con el mismo correo, y el segundo paso (no se confirma: Sofía se queda igual).
    await page.getByRole('button', { name: 'Cambiar correo' }).click();
    const hoja = page.getByRole('dialog');
    await foto(page, 'correo-1');
    await hoja.getByLabel('Tu correo nuevo').fill('sofia@prueba.mx');
    await hoja.getByRole('button', { name: 'Enviarme un código' }).click();
    await expect(hoja.getByText('Ese ya es tu correo.')).toBeVisible();
    await foto(page, 'correo-1-mismo');
    await hoja.getByLabel('Tu correo nuevo').fill(correoDe(page, 'sofi.mtz.capturas'));
    await hoja.getByRole('button', { name: 'Enviarme un código' }).click();
    const codigo = page.getByRole('dialog', { name: 'Escribe tu código.' });
    await expect(codigo).toBeVisible();
    await foto(page, 'correo-2');
    await codigo.getByLabel('Tu código de 6 números').fill(String(CODIGO) === '111111' ? '222222' : '111111');
    await expect(codigo.getByText('Mmm, ese código no coincide. ¿Puedes revisarlo de nuevo?')).toBeVisible();
    await foto(page, 'correo-2-mal');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // El esqueleto (`loading.tsx`) no se captura: en el servidor de pruebas la página contesta antes de que Next mande el
    // esqueleto, y detener la respuesta con `page.route` detiene también el esqueleto (llegan juntos). Sus valores salen
    // de `.f2-sk` y `datosArm` («Cargando») de mas-2f.css y mas-2f.js.
  });
});

test('Mis datos de una alumna nueva: sin Tu salud, el aviso, sin internet, el correo largo y «Cerrando…»', async ({ page, context }) => {
  await anchoDelDibujo(page);
  await alumnaLista(page, 'capturas');
  await visit(page, '/cuenta/datos');
  await foto(page, 'datos-sin-salud');

  await page.getByRole('button', { name: 'Cambiar celular' }).click();
  const hoja = page.getByRole('dialog', { name: 'Tu celular' });
  await context.setOffline(true);
  await hoja.getByRole('button', { name: 'Guardar' }).click();
  await expect(hoja.locator('#dato-falla')).toBeVisible();
  await foto(page, 'hoja-sin-internet');
  await context.setOffline(false);
  await hoja.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Listo: cambiamos tu celular.')).toBeVisible();
  await avisoQuieto(page);
  await foto(page, 'aviso-listo');
  await avisoSuelto(page);

  // Un correo largo, como el del dibujo: en celular se parte antes de la arroba.
  const largo = correoDe(page, 'renata.solis.martinez');
  await page.getByRole('button', { name: 'Cambiar correo' }).click();
  await page.getByRole('dialog').getByLabel('Tu correo nuevo').fill(largo);
  await page.getByRole('dialog').getByRole('button', { name: 'Enviarme un código' }).click();
  await page.getByRole('dialog', { name: 'Escribe tu código.' }).getByLabel('Tu código de 6 números').fill(CODIGO);
  // `h-av-cor-*` de la 4c: en celular y tableta el aviso corto; en computadora, el largo con el correo nuevo.
  await expect(page.getByText(esComputadora(page) ? `Listo. Desde ahora entras con ${largo}.` : 'Listo: cambiamos tu correo.')).toBeVisible();
  await avisoQuieto(page);
  await foto(page, 'correo-listo');
  await avisoSuelto(page);

  // «Cerrando…»: la petición se queda colgada (no llega al servidor) y la página se cierra al final.
  await page.route(/revoke-sessions/, () => undefined);
  await page.getByRole('button', { name: 'Cerrar en todos mis dispositivos' }).click();
  await expect(page.getByRole('button', { name: 'Cerrando…' })).toBeVisible();
  await foto(page, 'cerrando');
});

/** Detiene la siguiente acción de servidor (la petición con `next-action`) hasta que se llame a lo que devuelve. */
async function detenerAccion(page: Page): Promise<() => Promise<void>> {
  let soltar!: () => void;
  let siguio!: () => void;
  const suelta = new Promise<void>((r) => (soltar = r));
  const sigue = new Promise<void>((r) => (siguio = r));
  const patron = '**/cuenta/**';
  await page.route(patron, async (route) => {
    if (route.request().method() !== 'POST' || !(await route.request().headerValue('next-action'))) return route.fallback();
    await suelta;
    await route.continue();
    siguio();
  });
  // Se quita después de dejarla seguir: si se quita antes, Playwright da por atendida la petición detenida.
  return async () => {
    soltar();
    await sigue;
    await page.unroute(patron);
  };
}

test('Tu salud de una alumna nueva: sin llenar, falta la casilla, sin internet, guardando, guardó, la pregunta, borrando y borró', async ({ page, context }) => {
  await anchoDelDibujo(page);
  await alumnaLista(page, 'capturas-salud');
  await visit(page, '/cuenta/datos');
  const compu = esComputadora(page);
  // En computadora, la ventana sobre Mis datos; en celular, su página (también hasta abajo: no cabe en la pantalla).
  const abrir = async (liga: 'Llenarlo tu salud' | 'Actualizar tu salud') => {
    await page.getByRole('link', { name: liga, exact: true }).click();
    if (compu) await expect(page.getByRole('dialog', { name: 'Tu salud' })).toBeVisible();
    else await expect(page.getByRole('heading', { level: 1, name: 'Tu salud' })).toBeVisible();
  };
  const tuSalud = compu ? page.getByRole('dialog', { name: 'Tu salud' }) : page.locator('main');
  // Ya no hay alumnas nuevas que nunca la llenaron (lo de salud no se salta en el alta): abre con lo que dejó Conócete,
  // «No», «No» y su permiso. «Llenarlo» sale después de borrar (abajo).
  await abrir('Actualizar tu salud');
  await foto(page, 'salud-nunca', !compu);

  // Lo del dibujo («Con datos y permiso»): la lesión, embarazo «No» y el contacto.
  await tuSalud.getByRole('group', { name: '¿Tienes alguna lesión o molestia?' }).getByRole('button', { name: 'Sí' }).click();
  await tuSalud.getByLabel('Cuéntanos cuál').fill('Rodilla izquierda, operada en 2024');
  await tuSalud.getByRole('group', { name: '¿Estás embarazada?' }).getByRole('button', { name: 'No' }).click();
  await tuSalud.getByLabel('Su nombre').fill('Laura Martínez');
  await tuSalud.getByLabel('Su celular').fill('998 112 2244');
  await tuSalud.getByRole('button', { name: 'Guardar' }).click();
  await expect(tuSalud.getByText('Marca la casilla para guardar lo de tu salud.')).toBeVisible();
  await foto(page, 'salud-falta', !compu);

  await tuSalud.getByText(/Acepto que LÜMA guarde estos datos para cuidarme/).click({ position: { x: 4, y: 4 } });
  await context.setOffline(true);
  await tuSalud.getByRole('button', { name: 'Guardar' }).click();
  await expect(tuSalud.locator('#salud-falla')).toBeVisible();
  await foto(page, 'salud-sin-internet', !compu);
  await context.setOffline(false);

  let soltar = await detenerAccion(page);
  await tuSalud.getByRole('button', { name: 'Guardar' }).click();
  await expect(tuSalud.getByRole('button', { name: 'Guardando…' })).toBeVisible();
  await foto(page, 'salud-guardando', !compu);
  await soltar();
  await expect(page.getByText('Listo: guardamos lo de tu salud.')).toBeVisible();
  if (compu) await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText(/^Nos diste tu permiso el /).first()).toBeVisible();
  // El permiso ya venía del alta: en celular, lo que prueba que llegó lo leído de nuevo es la casilla otra vez sin marcar.
  if (!compu) await expect(tuSalud.getByRole('checkbox', { name: /Acepto que LÜMA guarde/ })).not.toBeChecked();
  await avisoQuieto(page);
  await foto(page, 'salud-guardo');
  await avisoSuelto(page);
  await expect(page.locator('[data-aviso]')).toHaveCount(0, { timeout: 10_000 }); // se va solo a los 6 s

  if (compu) await abrir('Actualizar tu salud');
  await foto(page, 'salud-con', !compu);

  // C1: con el permiso ya dado y sin la casilla, el error se ve entero sobre el pie (la ventana baja hasta él).
  await tuSalud.getByRole('button', { name: 'Guardar' }).click();
  const sinPermiso = tuSalud.getByRole('alert').filter({ hasText: 'Marca la casilla para guardar lo de tu salud.' });
  await expect(sinPermiso).toBeVisible();
  await foto(page, 'salud-con-falta');
  const e = (await sinPermiso.boundingBox())!;
  const pie = (await tuSalud.getByRole('button', { name: 'Guardar' }).locator('..').boundingBox())!;
  console.log(`${compu ? 'computadora' : 'celular'} · C1: error de ${Math.round(e.y)} a ${Math.round(e.y + e.height)}; pie desde ${Math.round(pie.y)}; pantalla de ${page.viewportSize()!.height}`);
  await tuSalud.getByText(/Acepto que LÜMA guarde estos datos para cuidarme/).click({ position: { x: 4, y: 4 } });

  await tuSalud.getByRole('button', { name: 'Borrar mis datos de salud' }).click();
  const pregunta = page.getByRole('dialog', { name: '¿Borrar tus datos de salud?' });
  await expect(pregunta).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await foto(page, 'salud-pregunta');

  soltar = await detenerAccion(page);
  await pregunta.getByRole('button', { name: 'Sí, borrar' }).click();
  await expect(pregunta.getByRole('button', { name: 'Borrando…' })).toBeVisible();
  await foto(page, 'salud-borrando');
  await soltar();
  await expect(page.getByText(compu ? 'Borramos tus datos de salud. Tu contacto de emergencia se quedó.' : 'Listo: borramos lo de tu salud.')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await avisoQuieto(page);
  await foto(page, 'salud-borro');
  await avisoSuelto(page);
  await expect(page.locator('[data-aviso]')).toHaveCount(0, { timeout: 10_000 }); // se va solo a los 6 s

  if (compu) await abrir('Llenarlo tu salud');
  await expect(tuSalud.getByText(/^Borraste tus datos de salud el /)).toBeVisible();
  await foto(page, 'salud-borrada', !compu);
});

// Escríbenos (tarea 13): contra `escribe-cel` y `escribe-pc` de `_local-r3-compartidas.html` (`arma.cjs b3`), cerrado y con
// el primer tema abierto, como el control «caso» del dibujo. En computadora, también a 1024 (el menú en íconos) y a 1440.
test.describe('Escríbenos, con Sofía', () => {
  test.use({ storageState: ALUMNA });

  test('cerrado y con «Un pago o mi paquete» abierto', async ({ page }) => {
    const anchos = esComputadora(page) ? [1280, 1024, 1440] : [390];
    for (const ancho of anchos) {
      if (esComputadora(page)) await page.setViewportSize({ width: ancho, height: 800 });
      const sufijo = ancho === 1280 || ancho === 390 ? '' : `-${ancho}`;
      await visit(page, '/cuenta/escribenos');
      await foto(page, `escribenos${sufijo}`, !esComputadora(page));
      await page.getByRole('button', { name: /^Un pago o mi paquete/ }).click();
      await expect(page.getByRole('button', { name: /^Un pago o mi paquete/ })).toHaveAttribute('aria-expanded', 'true');
      await foto(page, `escribenos-abierto${sufijo}`, !esComputadora(page));
    }
  });
});

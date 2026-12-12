import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { DUENA, ready, revisarAccesibilidad, visit } from './helpers';

// Con CAPTURAS y sin CAPTURAS_PERSONA estas cuentas no se siembran (scripts/e2e-cuentas-persona.ts): la red no las ve.
test.skip(!!process.env.CAPTURAS && !process.env.CAPTURAS_PERSONA, 'Sin sus cuentas de prueba');

/** Se lee al usarla: e2e-prepare la escribe al arrancar el servidor. */
const idDe = (clave: string) => (JSON.parse(readFileSync('tests/e2e/fixtures/cuentas-persona.json', 'utf8')) as Record<string, string>)[clave];
const sufijo = (proyecto: string) => (proyecto === 'telefono' ? 'Cel' : 'Compu');
const listo = (page: Page, texto: string | RegExp) => page.locator('[data-sonner-toast]').filter({ hasText: texto });
const MUESTRA = '/panel/muestrario/su-puesto';
const APOYO = 'Sus permisos pasan a ser los de ese puesto. Los que le habías cambiado a mano se pierden.';
/** En celular el aviso es un renglón (bloque 10, ELECCIONES-P10); en computadora, el de siempre en su tarjeta. */
const apoyoDe = (isMobile: boolean) => (isMobile ? 'Lo que le cambiaste a mano se pierde.' : APOYO);
const SIN_INTERNET = 'No se pudo guardar. Revisa tu internet y vuelve a intentar.';

/** La cuenta de una persona: la página en computadora, su hoja en celular (cambia de título con cada paso). */
async function abrirPersona(page: Page, clave: string, isMobile: boolean): Promise<Locator> {
  await visit(page, `/panel/usuarios/${idDe(clave)}`);
  const zona = isMobile ? page.getByRole('dialog') : page.getByRole('main');
  await expect(zona).toBeVisible();
  return zona;
}
/** En celular, una de sus dos pestañas. */
async function aLado(zona: Locator, isMobile: boolean, lado: 'Su cuenta' | 'Permisos') {
  if (isMobile) await zona.getByRole('radio', { name: lado === 'Permisos' ? /^Permisos · / : lado }).click();
}
async function abrirSuPuesto(page: Page, zona: Locator, nombre: string): Promise<Locator> {
  await zona.getByRole('button', { name: 'Su puesto', exact: true }).click();
  const hoja = page.getByRole('dialog', { name: `El puesto de ${nombre}` });
  await expect(hoja).toBeVisible();
  return hoja;
}

test.describe('«Su puesto»', () => {
  test.use({ storageState: DUENA });

  test('de Recepción a Coach: queda con lo de Coach, y así se guarda', async ({ page, isMobile }, info) => {
    const nombre = `Fer ${sufijo(info.project.name)}`;
    const zona = await abrirPersona(page, `fer-${info.project.name}`, isMobile);
    const hoja = await abrirSuPuesto(page, zona, nombre);
    await expect(hoja.getByRole('radio', { name: 'Recepción · el de hoy' })).toBeChecked();
    await expect(hoja.getByText(apoyoDe(isMobile))).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Elige otro puesto' })).toBeDisabled();
    await expect(hoja.getByRole('radio', { name: /Sin puesto/ })).toHaveCount(0);
    await revisarAccesibilidad(page);
    await hoja.getByRole('radio', { name: 'Coach' }).click();
    await hoja.getByRole('button', { name: 'Pasarla a Coach' }).click();
    const aviso = listo(page, `Listo. ${nombre} pasó a Coach.`);
    await expect(aviso).toBeVisible();
    await expect(aviso.getByRole('button', { name: 'Deshacer' })).toHaveCount(0);
    await expect(hoja).toHaveCount(0);
    for (const otraVez of [false, true]) {
      if (otraVez) {
        await page.reload();
        await ready(page);
      }
      await expect(zona.getByText(/^Coach · fer-/)).toBeVisible();
      await aLado(zona, isMobile, 'Permisos');
      await expect(zona.getByText('Lo de Coach', { exact: true })).toBeVisible();
      await expect(zona.getByText('Distinto de Coach')).toHaveCount(0);
    }
  });

  test('con un permiso recién tocado: su «Deshacer» se va y lo que queda es lo del puesto nuevo', async ({ page, isMobile }, info) => {
    const nombre = `Gala ${sufijo(info.project.name)}`;
    const zona = await abrirPersona(page, `gala-${info.project.name}`, isMobile);
    await aLado(zona, isMobile, 'Permisos');
    await expect(zona.getByText('Lo de Recepción · 1 cambio')).toBeVisible();
    await zona.getByRole('switch', { checked: true }).first().click();
    const deAntes = listo(page, new RegExp(`^Listo\\. ${nombre} ya no puede `));
    await expect(deAntes.getByRole('button', { name: 'Deshacer' })).toBeVisible();
    await expect(zona.getByText('Lo de Recepción · 2 cambios')).toBeVisible();
    await aLado(zona, isMobile, 'Su cuenta');
    const hoja = await abrirSuPuesto(page, zona, nombre);
    await hoja.getByRole('radio', { name: 'Coach' }).click();
    await hoja.getByRole('button', { name: 'Pasarla a Coach' }).click();
    await expect(listo(page, `Listo. ${nombre} pasó a Coach.`)).toBeVisible();
    await expect(deAntes).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Deshacer' })).toHaveCount(0);
    await aLado(zona, isMobile, 'Permisos');
    await expect(zona.getByText('Lo de Coach', { exact: true })).toBeVisible();
    await page.reload();
    await ready(page);
    await aLado(zona, isMobile, 'Permisos');
    await expect(zona.getByText('Lo de Coach', { exact: true })).toBeVisible();
  });

  test('con «Regresar a lo de su puesto» todavía guardando: el cambio de puesto espera y sí se hace', async ({ page, isMobile }, info) => {
    const nombre = `Iris ${sufijo(info.project.name)}`;
    const zona = await abrirPersona(page, `iris-${info.project.name}`, isMobile);
    await aLado(zona, isMobile, 'Permisos');
    let soltar = () => {};
    const espera = new Promise<void>((ok) => (soltar = ok));
    await page.route('**/panel/usuarios/**', async (r) => {
      if (r.request().method() === 'POST') await espera;
      await r.continue();
    });
    await zona.getByRole('button', { name: 'Regresar a lo de su puesto' }).click();
    await aLado(zona, isMobile, 'Su cuenta');
    const hoja = await abrirSuPuesto(page, zona, nombre);
    await hoja.getByRole('radio', { name: 'Coach' }).click();
    await hoja.getByRole('button', { name: 'Pasarla a Coach' }).click();
    soltar();
    await expect(listo(page, `Listo. ${nombre} pasó a Coach.`)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Deshacer' })).toHaveCount(0);
    await aLado(zona, isMobile, 'Permisos');
    await expect(zona.getByText('Lo de Coach', { exact: true })).toBeVisible();
  });

  test('el error de un permiso que falló justo antes se quita al quedar el puesto nuevo', async ({ page, isMobile }, info) => {
    test.skip(isMobile, 'En celular, con la hoja encima, ese error va en un aviso');
    const nombre = `Olga ${sufijo(info.project.name)}`;
    const zona = await abrirPersona(page, `olga-${info.project.name}`, false);
    let pedidas = 0;
    let soltar = () => {};
    const espera = new Promise<void>((ok) => (soltar = ok));
    await page.route('**/panel/usuarios/**', async (r) => {
      if (r.request().method() !== 'POST') return r.continue();
      pedidas += 1;
      if (pedidas > 1) return r.continue();
      await espera;
      await r.abort();
    });
    await zona.getByRole('switch', { checked: true }).first().click();
    const hoja = await abrirSuPuesto(page, zona, nombre);
    await hoja.getByRole('radio', { name: 'Coach' }).click();
    await hoja.getByRole('button', { name: 'Pasarla a Coach' }).click();
    soltar();
    await expect(listo(page, `Listo. ${nombre} pasó a Coach.`)).toBeVisible();
    await expect(zona.getByText('Lo de Coach', { exact: true })).toBeVisible();
    await expect(zona.getByRole('alert')).toHaveCount(0);
  });

  test('si otra persona le cambió el puesto mientras la hoja estaba abierta: no lo pisa, lo dice y marca el de ahora', async ({ page, browser, isMobile }, info) => {
    test.skip(isMobile, 'Basta en computadora: es del servidor');
    const nombre = `Rita ${sufijo(info.project.name)}`;
    const clave = `rita-${info.project.name}`;
    const hoja = await abrirSuPuesto(page, await abrirPersona(page, clave, false), nombre);
    await hoja.getByRole('radio', { name: 'Coach' }).click();
    const otra = await browser.newPage({ storageState: DUENA });
    const suya = await abrirSuPuesto(otra, await abrirPersona(otra, clave, false), nombre);
    await suya.getByRole('radio', { name: 'Gerencia' }).click();
    await suya.getByRole('button', { name: 'Pasarla a Gerencia' }).click();
    await expect(listo(otra, `Listo. ${nombre} pasó a Gerencia.`)).toBeVisible();
    await otra.close();
    await hoja.getByRole('button', { name: 'Pasarla a Coach' }).click();
    await expect(hoja.getByRole('alert')).toHaveText('Alguien cambió esto mientras lo veías.');
    await expect(hoja.getByRole('radio', { name: 'Gerencia · el de hoy' })).toBeVisible();
    // Ya lo vio: si aun así la quiere en Coach, se puede.
    await hoja.getByRole('button', { name: 'Pasarla a Coach' }).click();
    await expect(listo(page, `Listo. ${nombre} pasó a Coach.`)).toBeVisible();
  });

  for (const [paso, boton] of [
    ['Su puesto', 'Pasarla a Coach'],
    ['Su nombre y su correo', 'Guardar'],
    ['Desactivar su cuenta', 'Sí, desactivarla'],
  ] as const) {
    test(`«${paso}»: si falla después de salir de la cuenta, un aviso dice de quién era`, async ({ page, isMobile }) => {
      await visit(page, '/panel/usuarios');
      await page.getByRole('link', { name: /Dani/ }).first().click();
      const zona = isMobile ? page.getByRole('dialog') : page.getByRole('main');
      await zona.getByRole('button', { name: paso, exact: true }).click();
      if (paso === 'Su puesto') await page.getByRole('radio', { name: 'Coach' }).click();
      if (paso === 'Su nombre y su correo') await page.getByLabel('Nombre', { exact: true }).fill('Dani Ruiz');
      let soltar = () => {};
      const espera = new Promise<void>((ok) => (soltar = ok));
      await page.route('**/panel/usuarios/**', async (r) => {
        if (r.request().method() !== 'POST') return r.continue();
        await espera;
        await r.abort();
      });
      await page.getByRole('button', { name: boton }).click();
      await expect(page.getByRole('button', { name: 'Guardando…' })).toBeVisible();
      await page.goBack();
      await expect(page).toHaveURL(/\/panel\/usuarios$/);
      await expect(page.getByRole('button', { name: 'Guardando…' })).toHaveCount(0);
      soltar();
      await expect(listo(page, `Dani: ${SIN_INTERNET}`)).toBeVisible();
    });
  }

  test('sin puesto: se le da uno y aparecen sus permisos', async ({ page, isMobile }, info) => {
    const nombre = `Pili ${sufijo(info.project.name)}`;
    const zona = await abrirPersona(page, `pili-${info.project.name}`, isMobile);
    await expect(zona.getByRole('heading', { name: `${nombre} no tiene puesto` })).toBeVisible();
    await expect(zona.getByRole('switch')).toHaveCount(0);
    const hoja = await abrirSuPuesto(page, zona, nombre);
    await expect(hoja.getByRole('radio', { checked: true })).toHaveCount(0);
    await expect(hoja.getByText(apoyoDe(isMobile))).toHaveCount(0);
    await expect(hoja.getByRole('button', { name: 'Elige un puesto' })).toBeDisabled();
    await hoja.getByRole('radio', { name: 'Recepción' }).click();
    await hoja.getByRole('button', { name: 'Pasarla a Recepción' }).click();
    await expect(listo(page, `Listo. ${nombre} pasó a Recepción.`)).toBeVisible();
    await expect(page.getByText(`${nombre} no tiene puesto`)).toHaveCount(0);
    // El botón que la abrió ya no está: el foco sigue en «Su cuenta», no se pierde.
    await expect(zona.locator('[id^="accion-"]:focus')).toHaveCount(1);
    await aLado(zona, isMobile, 'Permisos');
    await expect(zona.getByText('Lo de Recepción', { exact: true })).toBeVisible();
    await expect(zona.getByRole('switch', { checked: true }).first()).toBeVisible();
  });

  test('con el teclado: flechas para elegir y Escape regresa a la persona sin cambiar nada', async ({ page, isMobile }) => {
    const zona = await abrirPersona(page, 'dani', isMobile);
    const abrir = zona.getByRole('button', { name: 'Su puesto', exact: true });
    await abrir.focus();
    await page.keyboard.press('Enter');
    const hoy = page.getByRole('radio', { name: 'Recepción · el de hoy' });
    await expect(hoy).toBeVisible();
    await hoy.focus();
    await page.keyboard.press('ArrowUp');
    const coach = page.getByRole('radio', { name: 'Coach' });
    await expect(coach).toBeChecked();
    await expect(coach).toBeFocused();
    await expect(page.getByRole('button', { name: 'Pasarla a Coach' })).toBeEnabled();
    await page.keyboard.press('Escape');
    if (isMobile) await expect(page.getByRole('dialog', { name: 'Dani' })).toBeVisible();
    await expect(abrir).toBeFocused();
    // Al volver a abrirla, empieza de cero.
    await page.keyboard.press('Enter');
    await expect(hoy).toBeChecked();
    await expect(page.getByRole('button', { name: 'Elige otro puesto' })).toBeDisabled();
  });

  test('mientras guarda no se cierra; sin internet, el error se ve y no cambió nada', async ({ page, isMobile }) => {
    const zona = await abrirPersona(page, 'dani', isMobile);
    const hoja = await abrirSuPuesto(page, zona, 'Dani');
    let soltar = () => {};
    const espera = new Promise<void>((ok) => (soltar = ok));
    await page.route('**/panel/usuarios/**', async (r) => {
      if (r.request().method() !== 'POST') return r.continue();
      await espera;
      await r.abort();
    });
    await hoja.getByRole('radio', { name: 'Coach' }).click();
    await hoja.getByRole('button', { name: 'Pasarla a Coach' }).click();
    await expect(hoja.getByRole('button', { name: 'Guardando…' })).toBeDisabled();
    await page.keyboard.press('Escape');
    // Mientras guarda no hay ✕ ni salida (D-66).
    await expect(hoja.getByRole('button', { name: 'Cerrar' })).toHaveCount(0);
    await expect(hoja).toBeVisible();
    soltar();
    await expect(hoja.getByRole('alert')).toHaveText(SIN_INTERNET);
    await expect(hoja.getByRole('radio', { name: 'Coach' })).toBeChecked();
    await hoja.getByRole('button', { name: 'No, dejarla así' }).click();
    await expect(hoja).toHaveCount(0);
    await aLado(zona, isMobile, 'Permisos');
    await expect(zona.getByText('Lo de Recepción · 2 cambios')).toBeVisible();
  });

  test('ocho puestos: si no caben, solo se desliza la lista; en computadora, dos columnas y 720', async ({ page, isMobile }) => {
    if (!isMobile) await page.setViewportSize({ width: 1280, height: 800 }); // la del dibujo
    await visit(page, `${MUESTRA}?n=8`);
    const lista = page.getByRole('radiogroup', { name: 'Puestos' });
    await expect(page.getByRole('button', { name: 'Elige otro puesto' })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: 'No, dejarla así' })).toBeInViewport({ ratio: 1 });
    await expect(page.getByText(apoyoDe(isMobile))).toBeInViewport({ ratio: 1 });
    const desliza = () => lista.evaluate((el) => el.scrollHeight > el.clientHeight);
    if (isMobile) {
      expect(await desliza()).toBe(true);
      // La hoja, no: solo la lista.
      expect(await lista.evaluate((el) => { const cuerpo = el.parentElement!.parentElement!; return cuerpo.scrollHeight - cuerpo.clientHeight; })).toBe(0);
    } else {
      expect(await desliza()).toBe(false);
      const hoja = page.getByRole('dialog');
      expect(await hoja.evaluate((el) => (el as HTMLElement).offsetWidth)).toBe(720);
      const x = (nombre: string) => page.getByRole('radio', { name: nombre }).evaluate((el) => Math.round(el.getBoundingClientRect().x));
      expect(await x('Recepción')).toBeGreaterThan(await x('Coach'));
      await visit(page, `${MUESTRA}?n=4`);
      expect(await hoja.evaluate((el) => (el as HTMLElement).offsetWidth)).toBe(500);
      await expect.poll(async () => (await x('Recepción')) - (await x('Coach'))).toBe(0);
      // Con la ventana baja, también: se desliza la lista y los botones se quedan a la vista.
      await page.setViewportSize({ width: 1280, height: 640 });
      await visit(page, `${MUESTRA}?n=8`);
      await expect(page.getByRole('button', { name: 'Elige otro puesto' })).toBeInViewport({ ratio: 1 });
      expect(await desliza()).toBe(true);
    }
    // Mientras quede lista por ver, abajo se desvanece; al llegar al final, ya no.
    const falta = () => lista.evaluate((el) => `${getComputedStyle(el).maskImage.includes('gradient')} ${getComputedStyle(el).getPropertyValue('--falta').trim()}`);
    await expect.poll(falta).toBe('true 48px');
    await lista.evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await expect.poll(falta).toBe('true 0px');
  });

  test('si el de hoy es de los últimos y la lista no cabe, abre con él a la vista', async ({ page, isMobile }) => {
    if (!isMobile) await page.setViewportSize({ width: 1280, height: 640 });
    await visit(page, `${MUESTRA}?n=8&hoy=p-ventas`);
    await expect(page.getByRole('radio', { name: 'Ventas · el de hoy' })).toBeInViewport({ ratio: 1 });
  });

  test('con «Más grande» y tres puestos, abre con el de hoy entero, arriba de lo que se desvanece', async ({ page, isMobile }) => {
    // En celular, sin la frase de cada puesto (bloque 10), tres caben enteros y la lista no rueda: lo prueba la de ocho.
    test.skip(isMobile, 'En celular tres puestos caben sin rodar');
    for (const [ancho, alto] of [[1024, 768]]) {
      await page.setViewportSize({ width: ancho, height: alto });
      await visit(page, `${MUESTRA}?n=3`);
      await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
      const lista = page.getByRole('radiogroup', { name: 'Puestos' });
      // Lo que sobra arriba y abajo de su tarjeta, ya sin lo desvanecido: nunca menos de cero.
      const sobra = () =>
        lista.evaluate((l) => {
          const suya = l.querySelector('input:checked')!.closest('label')!.getBoundingClientRect();
          const r = l.getBoundingClientRect();
          return Math.floor(Math.min(suya.top - r.top, r.bottom - parseFloat(getComputedStyle(l).getPropertyValue('--falta')) - suya.bottom) + 0.5);
        });
      expect(await lista.evaluate((l) => l.scrollHeight > l.clientHeight)).toBe(true);
      await expect.poll(sobra).toBeGreaterThanOrEqual(0);
      // Y ya que se desliza a mano, se queda donde se dejó aunque cambie el tamaño de algo.
      await lista.hover();
      await page.mouse.wheel(0, -2000);
      await expect.poll(() => lista.evaluate((l) => l.scrollTop)).toBe(0);
      await page.setViewportSize({ width: ancho, height: alto - 10 });
      await page.waitForTimeout(300);
      expect(await lista.evaluate((l) => l.scrollTop)).toBe(0);
    }
  });

  test('cada error va solo, en lugar del renglón de apoyo, y se quita al elegir otro', async ({ page, isMobile }) => {
    const APOYO = apoyoDe(isMobile);
    for (const [falla, texto] of [
      ['ultima', 'Tiene que quedar al menos una persona que pueda manejar las cuentas.'],
      ['no-te-lo-quites', 'No puedes quitarte este permiso. Pídeselo a otra persona que maneje las cuentas.'],
      ['red', SIN_INTERNET],
    ] as const) {
      await visit(page, `${MUESTRA}?n=5&falla=${falla}`);
      await page.getByRole('radio', { name: 'Coach' }).click();
      const pasar = page.getByRole('button', { name: 'Pasarla a Coach' });
      await pasar.click();
      await expect(page.getByRole('dialog').getByRole('alert')).toHaveText(texto);
      await expect(page.getByText(APOYO)).toHaveCount(0);
      await expect(pasar).toBeEnabled();
      await page.getByRole('radio', { name: 'Gerencia' }).click();
      await expect(page.getByRole('dialog').getByRole('alert')).toHaveCount(0);
      await expect(page.getByText(APOYO)).toBeVisible();
    }
  });

  test('un puesto que otra persona quitó: sale de la lista, el error se queda y el foco no se pierde', async ({ page }) => {
    await visit(page, `${MUESTRA}?n=5&falla=ya-no-existe`);
    await page.getByRole('radio', { name: 'Redes' }).click();
    await page.getByRole('button', { name: 'Pasarla a Redes' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog').getByRole('alert')).toHaveText('Ese puesto ya no existe. Elige otro.');
    await expect(page.getByRole('radio', { name: 'Redes' })).toHaveCount(0);
    await expect(page.getByRole('radio', { name: 'Recepción · el de hoy' })).toBeChecked();
    const boton = page.getByRole('button', { name: 'Elige otro puesto' });
    await expect(boton).toBeDisabled();
    await expect(boton).toBeFocused();
    await revisarAccesibilidad(page);
  });

  test('guardando: el botón lo dice y no hay «No, dejarla así»', async ({ page }) => {
    await visit(page, `${MUESTRA}?n=5&falla=espera`);
    await page.getByRole('radio', { name: 'Coach' }).click();
    await page.getByRole('button', { name: 'Pasarla a Coach' }).click();
    await expect(page.getByRole('button', { name: 'Guardando…' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'No, dejarla así' })).toHaveCount(0);
    await expect(page.getByRole('radio', { name: 'Gerencia' })).toBeDisabled();
    await revisarAccesibilidad(page);
  });
});

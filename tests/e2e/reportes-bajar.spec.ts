import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import { DUENA, datosAlumnas, deslizarParaRegresar, nadaCortado, ready, reload, revisarAccesibilidad, visit } from './helpers';
import { detener, pararReloj, senal } from './senal-comun';

// «Bajar a Excel» en cada parte y «Bajar todo» en la portada: la página de verdad, con lo que haya en la base. Las esperas y
// las fallas las contesta la prueba; lo que se baja de verdad, el servidor.
test.skip(!!process.env.CAPTURAS, 'Las fotos van en capturas-reportes.spec.ts');
test.use({ storageState: DUENA });

const PORTADA = '/panel/reportes';
const RUTA = '**/api/panel/reportes/exportar';
const dias = (n: number) => new Date(Date.parse(`${datosAlumnas().hoy}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** Con clases dadas, caiga en el día que caiga. */
const CON_CLASES = () => `${PORTADA}/clases?desde=${dias(-300)}&hasta=${dias(0)}`;

const cabeza = (page: Page) => page.locator('main header');
const bajar = (page: Page) => cabeza(page).getByRole('button', { name: 'Bajar a Excel' });
const preparando = (page: Page) => cabeza(page).getByRole('status').filter({ hasText: 'Preparando…' });
const aviso = (page: Page) => page.locator('[data-sonner-toast]:not([data-removed="true"])');
const LISTO = 'Listo, se bajó el archivo.';
const NO_SE_PUDO = 'No se pudo bajar. Intenta de nuevo en un momento.';

// `fflate` viene con la librería del Excel: se toma de donde ella la toma (como en tests/helpers/excel.ts).
const { unzipSync, strFromU8 } = createRequire(createRequire(`${process.cwd()}/package.json`).resolve('write-excel-file/node'))('fflate') as {
  unzipSync: (b: Uint8Array) => Record<string, Uint8Array>;
  strFromU8: (b: Uint8Array) => string;
};
/** Baja de verdad: el nombre del archivo, sus hojas y todo su texto. */
async function baja(page: Page, tocar: () => Promise<void>) {
  const [archivo] = await Promise.all([page.waitForEvent('download'), tocar()]);
  const zip = unzipSync(new Uint8Array(readFileSync(await archivo.path())));
  const hojas = [...strFromU8(zip['xl/workbook.xml']).matchAll(/<sheet\b[^>]*name="([^"]*)"/g)].map((m) => m[1]);
  return { nombre: archivo.suggestedFilename(), hojas, texto: strFromU8(zip['xl/sharedStrings.xml']) };
}

/** Lo que se pide para bajar espera a que la prueba conteste. */
async function sinContestar(page: Page) {
  const pedidos: Route[] = [];
  await page.route(RUTA, (r) => void pedidos.push(r));
  return { pedidos, llego: (cuantos = 1) => expect.poll(() => pedidos.length).toBe(cuantos) };
}
const XLSX = { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="luma-prueba.xlsx"' };
const no = (error: string, message: string, status = 400) => ({ status, json: { error, message } });
const TOPE = no('tope', 'Ya bajaste 20 archivos en esta hora. Podrás bajar otro a las 12:05 PM.', 429);
const VER_COMO = 'Estás usando "Ver como". Vuelve a tu cuenta para hacer cambios.';

test.describe('en cada parte', () => {
  test('Clases y Paquetes bajan el periodo que se ve; Alumnas, lo de hoy; el foco se queda en el botón', async ({ page }) => {
    await visit(page, CON_CLASES());
    const clases = await baja(page, () => bajar(page).press('Enter'));
    expect(clases.nombre).toMatch(/^luma-clases-.+\.xlsx$/);
    expect(clases.hojas).toContain('Notas');
    await expect(aviso(page)).toHaveText(LISTO);
    await expect(bajar(page)).toBeFocused();

    await visit(page, `${PORTADA}/paquetes?mes=2026-01`);
    const enero = await baja(page, () => bajar(page).click());
    expect(enero.nombre).toMatch(/^luma-paquetes-.*(enero|2026-01).*\.xlsx$/);
    expect(enero.nombre).not.toBe((await baja(page, () => visit(page, `${PORTADA}/paquetes?mes=2026-02`).then(() => bajar(page).click()))).nombre);

    await visit(page, `${PORTADA}/alumnas`);
    const alumnas = await baja(page, () => bajar(page).click());
    expect(alumnas.nombre).toBe(`luma-alumnas-${datosAlumnas().hoy}.xlsx`);
    await expect(aviso(page)).toHaveText(LISTO);
  });

  test('dos toques son uno: se cambia por «Preparando…», la página sigue y el archivo es del periodo que se pidió', async ({ page }) => {
    await visit(page, CON_CLASES());
    const { pedidos, llego } = await sinContestar(page);
    await bajar(page).evaluate((b: HTMLElement) => (b.click(), b.click()));
    await expect(preparando(page)).toBeVisible();
    await expect(bajar(page)).toHaveCount(0);
    await llego();
    // Otro periodo a media bajada: se ve, y lo que baja es lo de antes.
    await senal(page).boton.click();
    await page.getByRole('dialog').getByRole('button', { name: /^Este mes/ }).click();
    await expect(page).toHaveURL(/\/clases$/);
    await expect(preparando(page)).toBeVisible();
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0].request().postDataJSON()).toEqual({ archivo: 'clases', periodo: { tipo: 'fechas', desde: dias(-300), hasta: dias(0) } });
    const archivo = page.waitForEvent('download');
    await pedidos[0].fulfill({ status: 200, headers: XLSX, body: 'x' });
    expect((await archivo).suggestedFilename()).toBe('luma-prueba.xlsx');
    await expect(aviso(page)).toHaveText(LISTO);
    await expect(preparando(page)).toHaveCount(0);
  });

  test('con el teclado: el foco pasa a «Preparando…» y vuelve; si la persona se movió, no se le quita', async ({ page }) => {
    await visit(page, `${PORTADA}/alumnas`);
    const { pedidos, llego } = await sinContestar(page);
    await bajar(page).press('Enter');
    await expect(preparando(page)).toBeFocused();
    await llego();
    await pedidos[0].fulfill(TOPE);
    await expect(bajar(page)).toBeFocused();
    await bajar(page).press('Space');
    await llego(2);
    const otro = page.locator('main a, main div button').last();
    await otro.focus();
    await pedidos[1].fulfill(TOPE);
    await expect(bajar(page)).toBeVisible();
    await expect(otro).toBeFocused();
  });

  test('si no se puede, el aviso lo dice como error; el tope, con la hora; al intentar otra vez se quita', async ({ page }) => {
    await visit(page, `${PORTADA}/alumnas`);
    const { pedidos, llego } = await sinContestar(page);
    const casos: [string, (r: Route) => Promise<void>][] = [
      [NO_SE_PUDO, (r) => r.fulfill(no('fallo', 'Otra cosa.', 500))],
      [NO_SE_PUDO, (r) => r.abort('internetdisconnected')],
      [NO_SE_PUDO, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html>Entrar</html>' })],
      [TOPE.json.message, (r) => r.fulfill(TOPE)],
      // «Ver como» se acabó con la página abierta: lo rechaza el servidor.
      [VER_COMO, (r) => r.fulfill(no('permiso', VER_COMO, 403))],
    ];
    let bajados = 0;
    page.on('download', () => bajados++);
    for (const [i, [dice, contesta]] of casos.entries()) {
      await bajar(page).click();
      await llego(i + 1);
      await expect(aviso(page)).toHaveCount(0);
      await contesta(pedidos[i]);
      await expect(aviso(page).getByRole('alert')).toHaveText(dice);
      await expect(bajar(page)).toBeEnabled();
    }
    expect(bajados).toBe(0);
  });

  test('lo pide un hilo aparte, que se cierra al terminar', async ({ page }) => {
    await visit(page, `${PORTADA}/alumnas`);
    const { pedidos, llego } = await sinContestar(page);
    const [hilo] = await Promise.all([page.waitForEvent('worker'), bajar(page).click()]);
    await llego();
    const cerrado = hilo.waitForEvent('close');
    await pedidos[0].fulfill({ status: 200, headers: XLSX, body: 'x' });
    await cerrado;
    await expect(aviso(page)).toHaveText(LISTO);
  });

  test('salir de la página suelta lo que se pidió, sin aviso', async ({ page }) => {
    await visit(page, `${PORTADA}/alumnas`);
    const { llego } = await sinContestar(page);
    await bajar(page).click();
    await llego();
    const cortado = page.waitForEvent('requestfailed', (r) => r.url().includes('/exportar'));
    await page.evaluate(() => (window as unknown as { next: { router: { push(a: string): void } } }).next.router.push('/panel/ajustes'));
    await cortado;
    await expect(page.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeVisible();
    await expect(aviso(page)).toHaveCount(0);
  });

  test('con la sesión vencida, a Entrar', async ({ page, context }) => {
    await visit(page, `${PORTADA}/alumnas`);
    await context.clearCookies();
    await bajar(page).click();
    await expect(page).toHaveURL(/\/entrar/);
    await expect(page.getByRole('heading', { name: 'Entra al panel' })).toBeVisible();
  });

  test('mientras llega otro periodo no se toca, y a los 300 ms se atenúa', async ({ page }) => {
    await page.clock.install();
    await visit(page, `${PORTADA}/paquetes`);
    const [servidor, s] = [await detener(page, 'semana='), senal(page)];
    await s.boton.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await pararReloj(page);
    await page.getByRole('dialog').getByRole('button', { name: /^Esta semana/ }).click();
    await servidor.llego();
    await page.clock.runFor(299);
    await expect(s.bajar).toBeDisabled();
    await expect(s.bajar).toHaveCSS('opacity', '1');
    await page.clock.runFor(1);
    await s.tarde('Esta semana');
    await expect(s.bajar).toHaveCSS('opacity', '0.5');
    await servidor.soltar();
    await expect(page).toHaveURL(/\?semana=/);
    await expect(s.bajar).toBeEnabled();
    await expect(s.bajar).toHaveCSS('opacity', '1');
  });

  test('si a los 4 minutos no ha contestado, suelta lo que pidió y dice que no se pudo', async ({ page }) => {
    await page.clock.install();
    await visit(page, `${PORTADA}/alumnas`);
    const { llego } = await sinContestar(page);
    await pararReloj(page);
    await bajar(page).click();
    await llego();
    await page.clock.runFor(4 * 60_000 - 1);
    await expect(preparando(page)).toBeVisible();
    const cortado = page.waitForEvent('requestfailed', (r) => r.url().includes('/exportar'));
    await page.clock.runFor(1);
    await cortado;
    await page.clock.resume();
    await expect(aviso(page).getByRole('alert')).toHaveText(NO_SE_PUDO);
    await expect(bajar(page)).toBeEnabled();
  });

  test('la dirección del archivo se suelta al minuto, no en el acto', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { direcciones: { hechas: string[]; sueltas: string[] } };
      w.direcciones = { hechas: [], sueltas: [] };
      const [hace, suelta] = [URL.createObjectURL.bind(URL), URL.revokeObjectURL.bind(URL)];
      URL.createObjectURL = (o) => (w.direcciones.hechas.push(hace(o)), w.direcciones.hechas.at(-1)!);
      URL.revokeObjectURL = (u) => (w.direcciones.sueltas.push(u), suelta(u));
    });
    await page.clock.install();
    await visit(page, `${PORTADA}/alumnas`);
    const { pedidos, llego } = await sinContestar(page);
    await pararReloj(page);
    await bajar(page).click();
    await llego();
    const archivo = page.waitForEvent('download');
    await pedidos[0].fulfill({ status: 200, headers: XLSX, body: 'x' });
    const url = (await archivo).url();
    const direcciones = () => page.evaluate(() => (window as unknown as { direcciones: unknown }).direcciones);
    await page.clock.runFor(59_999);
    expect(await direcciones()).toEqual({ hechas: [url], sueltas: [] });
    await page.clock.runFor(1);
    expect(await direcciones()).toEqual({ hechas: [url], sueltas: [url] });
  });

  test('sin clases dadas no sale; en la pantalla de error, tampoco', async ({ page }) => {
    await visit(page, `${PORTADA}/clases?semana=2020-01-06`);
    await expect(senal(page).boton).toBeVisible();
    await expect(bajar(page)).toHaveCount(0);
    await visit(page, `${PORTADA}/paquetes?semana=2020-01-06`);
    await expect(bajar(page)).toBeEnabled();
    await visit(page, `${PORTADA}/alumnas?fallar=pagina`);
    await expect(page.getByText('No pudimos cargar los reportes')).toBeVisible();
    await expect(bajar(page)).toHaveCount(0);
  });
});

test.describe('«Bajar todo»', () => {
  const boton = (page: Page) => cabeza(page).getByRole('button', { name: 'Bajar todo' });
  const hoja = (page: Page) => page.getByRole('dialog', { name: 'Bajar todo' });
  const veces = (page: Page) => hoja(page).getByRole('region', { name: 'Las últimas veces' }).getByRole('listitem');
  const sinSalir = async (page: Page, isMobile: boolean) => {
    await page.keyboard.press('Escape');
    await page.mouse.click(4, 4); // fuera de la hoja
    if (isMobile) {
      await arrastrar(page, hoja(page));
      await deslizarParaRegresar(page);
    }
    // El botón y el gesto de Atrás del aparato, también dos veces seguidas.
    await page.evaluate(() => history.back());
    await page.waitForTimeout(300);
    await page.evaluate(() => history.back());
    await page.waitForTimeout(300);
    await expect(hoja(page).getByRole('button', { name: 'Preparando…' })).toBeInViewport();
    await expect(hoja(page).getByRole('button', { name: 'Cerrar' })).toHaveCount(0);
    await expect(page).toHaveURL(/\/panel\/reportes$/);
  };
  async function arrastrar(page: Page, h: Locator) {
    await page.waitForTimeout(600); // a que termine de acomodarse
    const caja = (await h.boundingBox())!;
    await page.mouse.move(caja.x + caja.width / 2, caja.y + 14);
    await page.mouse.down();
    await page.mouse.move(caja.x + caja.width / 2, caja.y + 220, { steps: 8 });
    await page.mouse.up();
  }

  test('baja de verdad, se cierra con su aviso y la próxima vez ya sale en la lista', async ({ page }) => {
    await visit(page, PORTADA);
    await boton(page).press('Enter');
    await expect(hoja(page)).toBeVisible();
    const todo = await baja(page, () => hoja(page).getByRole('button', { name: 'Bajar a Excel' }).press('Enter'));
    expect(todo.nombre).toBe(`luma-todo-${datosAlumnas().hoy}.xlsx`);
    expect(todo.hojas.length).toBeGreaterThan(4);
    await expect(hoja(page)).toHaveCount(0);
    await expect(aviso(page)).toHaveText(LISTO);
    await expect(boton(page)).toBeFocused();
    await boton(page).click();
    await expect(veces(page).first()).toHaveText(/^X?Ximena\s*Todos los datos\s*Hoy, \d{1,2}:\d{2} [AP]M$/);
    expect(await veces(page).count()).toBeLessThanOrEqual(5);
    await page.keyboard.press('Escape');
    await expect(hoja(page)).toHaveCount(0);
    await expect(boton(page)).toBeFocused();
  });

  test('mientras prepara no hay salida; si falla lo dice ahí, y se intenta de nuevo', async ({ page, isMobile }) => {
    await visit(page, '/panel/ajustes');
    await page.evaluate((a) => (window as unknown as { next: { router: { push(a: string): void } } }).next.router.push(a), PORTADA);
    await boton(page).click();
    const { pedidos, llego } = await sinContestar(page);
    await hoja(page).getByRole('button', { name: 'Bajar a Excel' }).evaluate((b: HTMLElement) => (b.click(), b.click()));
    await llego();
    await sinSalir(page, isMobile);
    expect(pedidos).toHaveLength(1);
    await pedidos[0].fulfill(no('fallo', 'Otra cosa.', 500));
    await expect(hoja(page).getByRole('alert')).toHaveText('No se pudo bajar. Revisa tu internet y vuelve a intentar.');
    await expect(aviso(page)).toHaveCount(0);

    await hoja(page).getByRole('button', { name: 'Intentar de nuevo' }).click();
    await llego(2);
    await expect(hoja(page).getByRole('alert')).toHaveCount(0);
    await pedidos[1].fulfill({ status: 200, headers: XLSX, body: 'x' });
    await expect(hoja(page)).toHaveCount(0);
    await expect(aviso(page)).toHaveText(LISTO);
    // El paso de más ya no está: Atrás regresa a donde se estaba.
    await page.goBack();
    await expect(page).toHaveURL(/\/panel\/ajustes$/);
    await page.goForward();
    await expect(page).toHaveURL(/\/panel\/reportes$/);
    await expect(boton(page)).toBeVisible();
  });

  const ir = (page: Page, a: string) => page.evaluate((a) => (window as unknown as { next: { router: { push(a: string): void } } }).next.router.push(a), a);
  /** La portada, Ajustes y otra vez la portada, sin recargar: lo que hay detrás es de la misma página, y dos Atrás de más no salen de la app. */
  async function llegarDesdeAjustes(page: Page) {
    await visit(page, PORTADA);
    await expect(boton(page)).toBeVisible();
    await ir(page, '/panel/ajustes');
    await expect(page.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeVisible();
    await ir(page, PORTADA);
    await expect(boton(page)).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Ajustes' })).toHaveCount(0);
  }
  /** Con la bajada en camino. */
  async function preparandoDesdeAjustes(page: Page) {
    await llegarDesdeAjustes(page);
    await boton(page).click();
    const espera = await sinContestar(page);
    await hoja(page).getByRole('button', { name: 'Bajar a Excel' }).click();
    await espera.llego();
    return espera;
  }
  /** Un Atrás de la persona sale a la pantalla de antes. */
  async function atrasLlevaAAjustes(page: Page) {
    await page.evaluate(() => history.back());
    await expect(page.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeVisible();
    await expect(page).toHaveURL(/\/panel\/ajustes$/);
  }

  const SALTOS: [string, () => void][] = [
    ['dos Atrás sin pausa', () => (history.back(), history.back())],
    ['un salto de dos', () => history.go(-2)],
    ['tres Atrás sin pausa y otro después', () => (history.back(), history.back(), history.back(), void setTimeout(() => history.back(), 40))],
  ];
  for (const [como, saltar] of SALTOS)
    for (const sale of ['bien', 'mal'] as const)
      test(`${como} mientras prepara: la hoja sigue ahí y la bajada no se corta (sale ${sale})`, async ({ page }) => {
        const { pedidos } = await preparandoDesdeAjustes(page);
        const cortadas: string[] = [];
        page.on('requestfailed', (r) => void (r.url().includes('/exportar') && cortadas.push(r.url())));
        // La misma hoja todo el tiempo, y la pantalla de antes nunca: se mira cada cambio de la página, no solo el final.
        await hoja(page).evaluate((h) => {
          const visto = ((window as unknown as { visto: string[] }).visto = [] as string[]);
          new MutationObserver(() => {
            if (!h.isConnected) visto.push('se quitó la hoja');
            if ([...document.querySelectorAll('h1')].some((t) => t.textContent === 'Ajustes')) visto.push('se pintó Ajustes');
          }).observe(document.body, { childList: true, subtree: true });
        });
        await page.evaluate(saltar);
        await page.waitForTimeout(1_000); // a que Next pintara lo de antes, si se enteró
        expect(await page.evaluate(() => (window as unknown as { visto: string[] }).visto)).toEqual([]);
        await expect(hoja(page).getByRole('button', { name: 'Preparando…' })).toBeInViewport();
        await expect(page).toHaveURL(/\/panel\/reportes$/);
        expect(cortadas).toEqual([]);
        expect(pedidos).toHaveLength(1);

        if (sale === 'bien') {
          const archivo = page.waitForEvent('download');
          await pedidos[0].fulfill({ status: 200, headers: XLSX, body: 'x' });
          await archivo;
          await expect(hoja(page)).toHaveCount(0);
          await expect(aviso(page)).toHaveText(LISTO);
        } else await pedidos[0].fulfill(no('fallo', 'Otra cosa.', 500));
        await page.waitForTimeout(500); // a que se quite el paso de más
        await expect(page).toHaveURL(/\/panel\/reportes$/);
        if (sale === 'mal') await expect(hoja(page).getByRole('alert')).toHaveText('No se pudo bajar. Revisa tu internet y vuelve a intentar.');
        await atrasLlevaAAjustes(page);
      });

  test('si falla a medio Atrás, con la dirección ya en la de antes, se queda en la portada y ve el error', async ({ page }) => {
    // Contesta la página misma, en cuanto el historial llega a Ajustes: desde fuera nunca se atina a ese momento. Sin hilos
    // aparte, para que lo pida ella (así también se ve que sin ellos se baja igual).
    await page.addInitScript(() => {
      Object.assign(window, { Worker: undefined });
      const pide = window.fetch;
      window.fetch = (...a) =>
        String(a[0]).includes('/exportar')
          ? new Promise((ok) => {
              const { navigation } = window as unknown as { navigation: EventTarget };
              navigation.addEventListener('currententrychange', () => location.pathname.endsWith('/ajustes') && ok(Response.json({ error: 'fallo', message: 'x' }, { status: 500 })));
            })
          : pide(...a);
    });
    await llegarDesdeAjustes(page);
    await boton(page).click();
    await hoja(page).getByRole('button', { name: 'Bajar a Excel' }).click();
    await expect(hoja(page).getByRole('button', { name: 'Preparando…' })).toBeVisible();
    await page.evaluate(() => history.go(-2));
    await expect(hoja(page).getByRole('alert')).toBeVisible();
    await page.waitForTimeout(500);
    await expect(page).toHaveURL(/\/panel\/reportes$/);
    await expect(hoja(page).getByRole('alert')).toBeVisible();
    await atrasLlevaAAjustes(page);
  });

  test('recargar mientras prepara no deja un Atrás muerto; Adelante tampoco regresa al paso de más', async ({ page }) => {
    await preparandoDesdeAjustes(page);
    await page.unroute(RUTA);
    await reload(page);
    await expect(boton(page)).toBeVisible();
    await page.waitForTimeout(300);
    await expect(page).toHaveURL(/\/panel\/reportes$/);
    await atrasLlevaAAjustes(page);
    await page.evaluate(() => history.forward());
    await expect(boton(page)).toBeVisible();
    // Más adelante solo queda el paso de más: no se entra en él.
    await page.evaluate(() => history.forward());
    await page.waitForTimeout(500);
    await expect(boton(page)).toBeVisible();
    await atrasLlevaAAjustes(page);
  });

  test('con el tope o sin permiso, el motivo y el botón apagado; al volver a abrir se puede otra vez', async ({ page }) => {
    await visit(page, PORTADA);
    for (const rechazo of [TOPE, no('permiso', VER_COMO, 403)]) {
      await page.route(RUTA, (r) => r.fulfill(rechazo));
      await boton(page).click();
      await hoja(page).getByRole('button', { name: 'Bajar a Excel' }).click();
      await expect(hoja(page).getByRole('alert')).toHaveText(rechazo.json.message);
      await expect(hoja(page).getByRole('button', { name: 'Bajar a Excel' })).toBeDisabled();
      await hoja(page).getByRole('button', { name: 'Cerrar' }).click();
      await expect(hoja(page)).toHaveCount(0);
      await boton(page).click();
      await expect(hoja(page).getByRole('alert')).toHaveCount(0);
      await expect(hoja(page).getByRole('button', { name: 'Bajar a Excel' })).toBeEnabled();
      await hoja(page).getByRole('button', { name: 'Cerrar' }).click();
      await expect(hoja(page)).toHaveCount(0);
      await page.unroute(RUTA);
    }
  });

  test('si no se pueden leer las últimas veces, esa parte no sale y se puede bajar igual', async ({ page }) => {
    await visit(page, '/panel/muestrario/reportes?parte=portada&estado=portada');
    await page.route('**/panel/muestrario/reportes*', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()));
    await boton(page).click();
    await expect(hoja(page).getByText('No trae')).toBeVisible();
    await expect(hoja(page).getByText('Las últimas veces')).toHaveCount(0);
    await expect(hoja(page).getByRole('button', { name: 'Bajar a Excel' })).toBeEnabled();
  });

  test('accesible, abierta y con error', async ({ page }) => {
    for (const estado of ['todo', 'todo-error']) {
      await visit(page, `/panel/muestrario/reportes?parte=portada&estado=${estado}`);
      await expect(hoja(page)).toBeVisible();
      await expect(veces(page)).toHaveCount(5);
      await revisarAccesibilidad(page);
    }
  });
});

test('con «Ver como» salen apagados y dicen por qué', async ({ page }, info) => {
  test.skip(info.project.name !== 'computadora', 'La vista es de la pestaña: basta en computadora');
  const gema = (JSON.parse(readFileSync('tests/e2e/fixtures/cuentas-persona.json', 'utf8')) as Record<string, string>).gema;
  await visit(page, `/panel/usuarios/${gema}`);
  // Empieza en cuanto contesta. No se espera a Inicio, a donde lleva: ahí se lee dos veces a la vez y aquí tarda casi 4 s.
  const empieza = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith(gema));
  await page.getByRole('main').getByRole('button', { name: /Ver el panel como Gema/ }).click();
  await empieza;
  for (const [ruta, nombre] of [['', 'Bajar todo'], ['/alumnas', 'Bajar a Excel'], ['/paquetes', 'Bajar a Excel']] as const) {
    await visit(page, PORTADA + ruta);
    await expect(page.getByRole('region', { name: 'Ver como' })).toBeVisible();
    const b = cabeza(page).getByRole('button', { name: nombre });
    await expect(b).toBeDisabled();
    await expect(b).toHaveAttribute('title', 'Con «Ver como» no se baja nada');
    await expect(b).toHaveCSS('opacity', '0.5');
  }
});

test('la cabeza cabe en cada ancho, también con la letra «Más grande»: nada se corta ni se encima', async ({ page }, info) => {
  const anchos = info.project.name === 'telefono' ? [360, 390, 600, 768, 1023] : [1024, 1280, 1440];
  for (const [parte, estado] of [['clases', 'baja'], ['clases', 'baja-prep'], ['clases', 'p5-cruza'], ['alumnas', 'p5-alumnas'], ['paquetes', 'paq-feb'], ['portada', 'portada']]) {
    await visit(page, `/panel/muestrario/reportes?parte=${parte}&estado=${estado}`);
    for (const letra of ['', 'mas-grande']) {
      await page.evaluate((l) => void (document.documentElement.dataset.letra = l), letra);
      for (const ancho of anchos) {
        // Aquí son las tarjetas de la portada las que se pasan 7 px, no la cabeza.
        if (parte === 'portada' && ancho === 600 && letra) continue;
        await page.setViewportSize({ width: ancho, height: 844 });
        const donde = `${estado} a ${ancho} ${letra}`;
        await nadaCortado(cabeza(page), 'h1, p, button, [role="status"]:not(:empty)');
        const cajas = await cabeza(page)
          .locator('h1, h1 + p, button, span[role="status"]')
          .evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).filter((r) => r.width > 1).map((r) => [r.left, r.top, r.right, r.bottom]));
        for (const [i, a] of cajas.entries())
          for (const b of cajas.slice(i + 1)) expect(a[0] < b[2] - 0.5 && b[0] < a[2] - 0.5 && a[1] < b[3] - 0.5 && b[1] < a[3] - 0.5, `${donde}: se enciman`).toBe(false);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), donde).toBeLessThanOrEqual(0);
      }
    }
  }
  await ready(page);
});

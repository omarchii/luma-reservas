import { expect, test, type Locator, type Page } from '@playwright/test';
import { ESPERA_COMPU, OFERTA_CEL, OFERTA_COMPU, OFERTA_SIN, OFERTA_VENCE, casos, esComputadora, visit } from './alumna-helpers';
import { avisoSuelto, fotoFijaDe } from './capturas-comun';

// Capturas de los tres puntos del 2e-espera (D-31; ELECCIONES-2E §11), para compararlas con el dibujo
// (AWx3xLFNJmwsWKrAfEQ6W7 v1, `2e-tres-puntos.html`). Solo con TRES_PUNTOS=1; quedan en fidelidad/tres-puntos/ (no va a
// git). Sin CAPTURAS la semana va en 7 columnas (la clase del domingo de e2e-prepare); con CAPTURAS=1, en 6.
//
// Se corre sola: `TRES_PUNTOS=1 ... playwright test --project=alumna-preparar --project=alumna-telefono
// --project=alumna-computadora capturas-tres-puntos`. Solo mira: la ✕ de los avisos solo se recuerda en la sesión del
// navegador de la prueba, y el «No lo quiero» de Irene se corta antes de llegar.
// Cada captura sale con fotoFija (capturas-comun.ts), como la red de la base compartida (pnpm red alumna): sin animaciones
// y sin reloj. Las horas, las fechas, «hace N min», las cuentas regresivas (también su aro) y el saludo se escriben fijos en
// la imagen («12:00», «7 de diciembre», «1 h 30 min»):
// al compararla con el dibujo, esas letras no son las de la app.
test.skip(!process.env.TRES_PUNTOS, 'Solo con TRES_PUNTOS=1');
test.setTimeout(180_000);

const ANCHOS_PC = [1024, 1200, 1280, 1440];

async function quieta(page: Page) {
  await page.mouse.move(0, 0);
  await page.waitForTimeout(700);
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished.catch(() => undefined))));
}

async function foto(l: Locator, nombre: string) {
  await quieta(l.page());
  await l.scrollIntoViewIfNeeded();
  await fotoFijaDe(l, `fidelidad/tres-puntos/${nombre}.png`);
}

/**
 * Cierra los avisos «Se liberó tu lugar» que salen al abrir la app (Olga trae dos). Al cerrarlos sale el aviso que flota
 * (D-63), que en computadora tapa los botones de «Ver la semana» y «Ver el día»: con las cuentas quietas de las capturas no
 * se iría, así que se suelta su cuenta y se espera a que se vaya (sus 8 s), antes de seguir.
 */
async function cierraAvisos(page: Page) {
  const ventana = page.getByRole('dialog', { name: /Se liberó tu/ });
  let cerradas = 0;
  for (let i = 0; i < 2 && (await ventana.count()); i++, cerradas++) await ventana.getByRole('button', { name: 'Cerrar y decidir después' }).click();
  if (!cerradas) return;
  const flota = page.locator('[data-aviso-oferta]');
  await expect(flota).toBeVisible();
  await avisoSuelto(page);
  await expect(flota).toHaveCount(0, { timeout: 15_000 });
}

async function conLaSemana(page: Page, fn: (semana: Locator) => Promise<void>) {
  await page.getByRole('button', { name: 'Ver la semana' }).filter({ visible: true }).click();
  try {
    await fn(page.getByRole('region', { name: 'Las clases de la semana' }));
  } finally {
    await page.setViewportSize({ width: 1440, height: 900 });
    await Promise.all([
      page.waitForResponse((r) => r.request().method() === 'POST' && r.request().headers()['next-action'] !== undefined),
      page.getByRole('button', { name: 'Ver el día' }).filter({ visible: true }).click(),
    ]);
  }
}

test.describe('La semana (Olga: «Te espera» y «Tuya»)', () => {
  test.use({ storageState: OFERTA_COMPU });
  test('a 1024, 1200, 1280 y 1440', async ({ page }, info) => {
    test.skip(info.project.name !== 'alumna-computadora', 'Computadora');
    await visit(page, '/');
    await cierraAvisos(page);
    await conLaSemana(page, async (semana) => {
      const dias = await semana.getAttribute('data-dias');
      for (const width of ANCHOS_PC) {
        await page.setViewportSize({ width, height: 1000 });
        await foto(semana, `semana-olga-${dias}d-${width}`);
      }
      // G34: la semana en números con el punto gris («Ya pasó» o «Cerrada») y, si hay, un turno con dos coaches («Dos»).
      // Depende de la hora: la semana trae las clases de hoy que e2e-prepare creó, y las crea desde la hora de arranque;
      // el cierre por omisión es de 0 minutos. Así, el punto gris solo sale si una clase de hoy empieza durante la corrida.
      // Sin ninguna, lo avisa y no la toma. Para tomarla: `TRES_PUNTOS=1 pnpm test:e2e:hora "<día> 07:59:10" …` (la de las 8:00
      // ya pasó cuando llega esta prueba); e2e-hora.cjs pasa TRES_PUNTOS al contenedor y saca las capturas a
      // test-results-hora/fidelidad.
      await page.setViewportSize({ width: 1024, height: 1000 });
      const grises = await semana.locator('.sr-only').filter({ hasText: /ya pasó|reservas cerradas/ }).count();
      const dos = await semana.locator('small').filter({ hasText: /^Dos/ }).count();
      console.log(`semana a 1024: ${grises} clases con punto gris, ${dos} turnos con «Dos»`);
      if (grises) await foto(semana, `semana-gris-${dias}d-1024`);
      else info.annotations.push({ type: 'sin punto gris', description: 'A esta hora no hay clases pasadas ni cerradas en la semana' });
      // Otra coach: la primera del filtro; las demás quedan apagadas.
      await page.getByRole('group', { name: 'Elegir coach' }).getByRole('button').first().click();
      await expect(page).toHaveURL(/coach=/);
      for (const width of [1024, 1440]) {
        await page.setViewportSize({ width, height: 1000 });
        await foto(semana, `semana-otra-coach-${dias}d-${width}`);
      }
      await page.getByRole('status').filter({ hasText: 'Solo las clases de' }).getByRole('button', { name: 'Ver todas' }).click();
    });
  });
});

test.describe('La semana (Elena: «En lista» y la elegida)', () => {
  test.use({ storageState: ESPERA_COMPU });
  test('la elegida con su contorno, a 1024 y 1440', async ({ page }, info) => {
    test.skip(info.project.name !== 'alumna-computadora', 'Computadora');
    await visit(page, '/');
    await conLaSemana(page, async (semana) => {
      const dias = await semana.getAttribute('data-dias');
      // Elegida «En lista» (la clase donde espera) y elegida con lugares (la primera libre).
      await visit(page, `/clase/${casos('compu').anotada}`);
      for (const width of [1024, 1440]) {
        await page.setViewportSize({ width, height: 1000 });
        await foto(semana, `semana-elegida-en-lista-${dias}d-${width}`);
      }
      const libre = semana.getByRole('link', { name: /lugares?\. Reservar$/ }).first();
      const href = (await libre.getAttribute('href'))!;
      await visit(page, href);
      for (const width of [1024, 1440]) {
        await page.setViewportSize({ width, height: 1000 });
        await foto(semana, `semana-elegida-libre-${dias}d-${width}`);
      }
      await visit(page, '/');
    });
  });
});

test.describe('La semana en celular', () => {
  test.use({ storageState: OFERTA_CEL });
  test('a 390', async ({ page }, info) => {
    test.skip(info.project.name !== 'alumna-telefono', 'Celular');
    await visit(page, '/');
    await cierraAvisos(page);
    await conLaSemana(page, async (semana) => {
      await foto(semana, `semana-olga-${await semana.getAttribute('data-dias')}d-390`);
    });
  });
});

/** El boleto «Se liberó tu lugar» de Mis clases, el que se ve en ese ancho. */
const boleto = (page: Page) => page.getByRole('article', { name: /^Se liberó tu lugar/ }).filter({ visible: true }).first();

for (const [caso, estado] of [
  ['con-clases', OFERTA_COMPU],
  ['sin-clases', OFERTA_SIN],
] as const) {
  test.describe(`El boleto de Mis clases (${caso})`, () => {
    test.use({ storageState: estado });
    test('a 390, 1024, 1200, 1280 y 1440', async ({ page }) => {
      await visit(page, '/mis-clases');
      if (!esComputadora(page)) return foto(boleto(page), `boleto-${caso}-390`);
      for (const width of ANCHOS_PC) {
        await page.setViewportSize({ width, height: 1000 });
        await foto(boleto(page), `boleto-${caso}-${width}`);
      }
    });
  });
}

// G34: el boleto con fallo solo (Olga, con clases): sin el renglón sin clases. La acción se corta antes de llegar, así que
// su lugar sigue ofrecido para las demás pruebas.
test.describe('El boleto de Mis clases (con fallo, con clases)', () => {
  test.use({ storageState: OFERTA_COMPU });
  test('a 1024, 1200, 1280 y 1440', async ({ page }, info) => {
    test.skip(info.project.name !== 'alumna-computadora', 'Computadora');
    await visit(page, '/mis-clases');
    await page.route('**/*', (route) => (route.request().method() === 'POST' && route.request().headers()['next-action'] !== undefined ? route.abort('internetdisconnected') : route.fallback()));
    await boleto(page).getByRole('button', { name: /^No lo quiero/ }).click();
    await expect(boleto(page).getByRole('alert')).toBeVisible();
    for (const width of ANCHOS_PC) {
      await page.setViewportSize({ width, height: 1000 });
      console.log(`boleto con fallo, con clases, a ${width}: ${(await boleto(page).boundingBox())!.height.toFixed(1)} px de alto`);
      await foto(boleto(page), `boleto-fallo-solo-${width}`);
    }
  });
});

// El de Irene (sin clases para ese día): con el fallo no sale el renglón sin clases (G33).
test.describe('El boleto de Mis clases (con fallo)', () => {
  test.use({ storageState: OFERTA_VENCE });
  test('a 1024, 1200, 1280 y 1440', async ({ page }, info) => {
    test.skip(info.project.name !== 'alumna-computadora', 'Computadora');
    await visit(page, '/mis-clases');
    await page.route('**/*', (route) => (route.request().method() === 'POST' && route.request().headers()['next-action'] !== undefined ? route.abort('internetdisconnected') : route.fallback()));
    await boleto(page).getByRole('button', { name: /^No lo quiero/ }).click();
    await expect(boleto(page).getByRole('alert')).toBeVisible();
    for (const width of ANCHOS_PC) {
      await page.setViewportSize({ width, height: 1000 });
      console.log(`boleto con fallo, sin clases, a ${width}: ${(await boleto(page).boundingBox())!.height.toFixed(1)} px de alto`);
      await foto(boleto(page), `boleto-fallo-${width}`);
    }
  });
});

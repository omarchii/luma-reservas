import { existsSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, OFERTA_SIN, esComputadora, letraGrande, visit } from './alumna-helpers';
import { fotoFija } from './capturas-comun';

// La tira con más de 7 días (D1), para compararla con `cal6` del bloque 6. Solo con CAPTURAS=1 y E2E_ABRE_DIAS=30: sin la
// variable (como en pnpm red alumna) no corre. Quedan en fidelidad/alumna/<ancho>/ (no va a git). Con CAPTURAS_ESCENA_AJUSTES=1
// (scripts/e2e-datos-escena-ajustes.ts) las fotos arman la escena del dibujo: el día elegido tiene mañana y tarde, coaches con
// foto, una clase llena, «Último lugar»; la fecha depende de hoy (fixtures/escena-ajustes.json). Sin ella, el día de hoy.
test.skip(!process.env.CAPTURAS || !process.env.E2E_ABRE_DIAS, 'Solo con CAPTURAS=1 y E2E_ABRE_DIAS=30');
test.setTimeout(180_000);
test.use({ storageState: ALUMNA });

const EN_COMPUTADORA = [
  [1024, 768],
  [1280, 800],
  [1440, 900],
] as const;
// El celular y, con él, la tableta (D-58: sin dibujo de la tira larga; se queda como hoy).
const EN_CELULAR = [
  [390, 844],
  [768, 1024],
] as const;

/** El día de la escena (si hay): lo elige en la tira, como lo haría ella. */
async function elegirLaEscena(page: Page) {
  const ruta = 'tests/e2e/fixtures/escena-ajustes.json';
  if (!process.env.CAPTURAS_ESCENA_AJUSTES || !existsSync(ruta)) return;
  const { dia } = JSON.parse(readFileSync(ruta, 'utf8')) as { dia: number };
  const boton = page.getByRole('group', { name: 'Días' }).getByRole('button').filter({ has: page.locator('b', { hasText: new RegExp(`^${dia}$`) }) });
  await boton.first().click();
  await expect(boton.first()).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.move(0, 0);
  await page.waitForTimeout(500);
}

async function foto(page: Page, ancho: number, nombre: string) {
  // El cursor a una orilla: sobre un botón saldría con su color de «al pasar el cursor».
  await page.mouse.move(0, 0);
  await fotoFija(page, `fidelidad/alumna/${ancho}/tira-larga-${nombre}.png`);
}

test('la tira larga: al abrir y deslizada lejos', async ({ page }) => {
  const anchos = esComputadora(page) ? EN_COMPUTADORA : EN_CELULAR;
  for (const [ancho, alto] of anchos) {
    await page.setViewportSize({ width: ancho, height: alto });
    await visit(page, '/?vista=dia');
    await elegirLaEscena(page);
    await foto(page, ancho, 'abre');
    // Como `p.cal6.que=lejos` del dibujo: la tira al 62 %.
    await page.getByRole('group', { name: 'Días' }).evaluate((t) => t.scrollTo({ left: Math.round(t.scrollWidth * 0.62) }));
    if (ancho !== 768) await expect(page.getByRole('button', { name: 'Hoy', exact: true })).toBeVisible();
    await page.waitForTimeout(300);
    await foto(page, ancho, 'lejos');
  }
});

// --- Bloque 14, parte B (versión 1797213017-de82): las fotos para comparar con sus pantallas, en fidelidad/b14-b/ ---
// <estado>-<ancho>-app.png; su par del dibujo (<estado>-<ancho>-dibujo.png) lo saca la sesión con su propio script.

const B14 = 'fidelidad/b14-b';
const tira = (page: Page) => page.getByRole('group', { name: 'Días' }).filter({ visible: true });
/** Elige el día `n` de la tira como lo haría ella con el dedo, sin que Playwright la deslice antes para verlo. */
async function elegir(page: Page, n: number | 'ultimo') {
  const dias = tira(page).getByRole('button');
  const b = n === 'ultimo' ? dias.last() : dias.nth(n);
  await b.evaluate((e) => (e as HTMLButtonElement).click());
  await expect(b).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(600);
}
/**
 * Con CAPTURAS_ESCENA_B14=1 (scripts/e2e-datos-escena-b14.ts), el día de la escena (mañana y tarde como el dibujo); sin ella,
 * el día `n`. Solo en los estados en que el dibujo no pide un día por su lugar en la tira.
 */
async function elegirEscenaO(page: Page, n: number) {
  if (process.env.CAPTURAS_ESCENA_B14) await elegirLaEscena(page);
  else await elegir(page, n);
  await page.waitForTimeout(400);
}
/**
 * B5 «a medio camino» (`p14bs`, `donde=medio`): con hoy elegido, la tira deslizada hasta el 1 de enero, como el dibujo: en
 * celular y tableta con medio día del anterior a la vista; en computadora, el 1 en la orilla.
 */
async function aMedioCamino(page: Page) {
  const medio = !esComputadora(page);
  await tira(page).evaluate((t, medio) => {
    const dias = [...t.querySelectorAll('button')];
    const uno = dias.find((b, i) => i > 0 && b.querySelector('b')?.textContent === '1');
    if (!uno) throw new Error('La tira no llega al 1 de enero');
    const izq = parseFloat(getComputedStyle(t).paddingLeft) || 0;
    const x = uno.getBoundingClientRect().left - t.getBoundingClientRect().left;
    t.scrollTo({ left: t.scrollLeft + x - izq - (medio ? uno.offsetWidth / 2 + 8 : 0), behavior: 'instant' });
  }, medio);
  await page.waitForTimeout(600);
}
async function fotoB(page: Page, estado: string, ancho: number) {
  await page.mouse.move(0, 0);
  await page.waitForTimeout(300);
  await fotoFija(page, `${B14}/${estado}-${ancho}-app.png`);
}

test('bloque 14 B: tableta, celular, letra al 150 % y la tira al final', async ({ page }) => {
  if (!esComputadora(page)) {
    // B1 (`p14bt-tab`) con el dedo, a 600, 768 y 1023, al abrir (hoy elegido, sin deslizar); B6 (`p14bq`): el día que asomaba
    // cortado, y uno lejano; B7 (`p14bz-tab`): 768 con un día lejano elegido; B5 (`p14bs`): al final y a medio camino; B2 en
    // tableta (`p14bl-tab`), con la letra al 150 %.
    for (const ancho of [600, 768, 1023]) {
      await page.setViewportSize({ width: ancho, height: 1024 });
      await visit(page, '/?vista=dia');
      await fotoB(page, 'tab', ancho);
    }
    for (const [ancho, alto, cortado] of [
      [390, 844, 6],
      [600, 1024, 7],
      [768, 1024, 7],
      [1023, 1024, 7],
    ] as const) {
      await page.setViewportSize({ width: ancho, height: alto });
      await visit(page, '/?vista=dia');
      await elegir(page, cortado);
      await fotoB(page, 'asoma', ancho);
      if (ancho === 390 || ancho === 768) {
        await visit(page, '/?vista=dia');
        await elegir(page, 'ultimo');
        await fotoB(page, 'asoma-ultimo', ancho);
        await visit(page, '/?vista=dia');
        await aMedioCamino(page);
        await fotoB(page, 'medio', ancho);
      }
      await visit(page, '/?vista=dia');
      await tira(page).evaluate((t) => t.scrollTo({ left: t.scrollWidth }));
      await fotoB(page, 'fin', ancho);
    }
    await page.setViewportSize({ width: 768, height: 1024 });
    await visit(page, '/?vista=dia');
    await elegir(page, 12);
    await fotoB(page, 'lejos', 768);
    await visit(page, '/?vista=dia');
    await letraGrande(page);
    await elegirEscenaO(page, 3);
    await fotoB(page, 'letra150', 768);
    return;
  }
  // Computadora: B2 (`p14bl-pc`) con otro día elegido, a 1024, 1280 y 1440; B5 (`p14bs-pc`) al final; tableta con ratón (B1).
  for (const [ancho, alto] of EN_COMPUTADORA) {
    await page.setViewportSize({ width: ancho, height: alto });
    await visit(page, '/?vista=dia');
    await tira(page).evaluate((t) => t.scrollTo({ left: t.scrollWidth }));
    await fotoB(page, 'fin', ancho);
    await visit(page, '/?vista=dia');
    await letraGrande(page);
    await elegirEscenaO(page, 3);
    await fotoB(page, 'letra150', ancho);
    if (ancho === 1280) {
      await visit(page, '/?vista=dia');
      await aMedioCamino(page);
      await fotoB(page, 'medio', ancho);
    }
  }
  // Con ratón, al abrir.
  await page.setViewportSize({ width: 768, height: 1024 });
  await visit(page, '/?vista=dia');
  await fotoB(page, 'tab-raton', 768);
});

test.describe('bloque 14 B: con el aviso de lugar liberado', () => {
  test.use({ storageState: OFERTA_SIN });
  // B3 (`p14ba`) en celular, tableta y computadora; B4 (`p14bm-pc`, `p14bn-pc`): computadora con la letra normal y al 150 %.
  test('el aviso, con otro día elegido', async ({ page }) => {
    const casos: [number, number, boolean][] = esComputadora(page)
      ? [...EN_COMPUTADORA.map(([w, h]) => [w, h, false] as [number, number, boolean]), ...EN_COMPUTADORA.map(([w, h]) => [w, h, true] as [number, number, boolean])]
      : [
          [390, 844, false],
          [600, 1024, false],
          [768, 1024, false],
          [1023, 1024, false],
        ];
    for (const [ancho, alto, grande] of casos) {
      await page.setViewportSize({ width: ancho, height: alto });
      // Sale una vez por visita (sessionStorage): se limpia para que vuelva a salir.
      await page.evaluate(() => sessionStorage.clear()).catch(() => undefined);
      await visit(page, '/?vista=dia');
      if (grande) await letraGrande(page);
      // Primero la ventana del lugar; con la ✕, sale el aviso.
      await page.getByRole('dialog').getByRole('button', { name: 'Cerrar y decidir después' }).click();
      const aviso = page.locator('[data-aviso-oferta]');
      await expect(aviso).toBeVisible();
      await aviso.dispatchEvent('pointerover');
      await elegirEscenaO(page, 3);
      await expect(aviso).toBeVisible();
      // El cursor a una orilla: sobre la campana saldría con su color de «al pasar el cursor».
      await page.mouse.move(0, 0);
      await page.waitForTimeout(500);
      await fotoFija(page, `${B14}/aviso${grande ? '150' : ''}-${ancho}-app.png`);
    }
  });
});

// Sin foto: «Este día no hay clases», «Cargando las clases…» y «No pudimos cargar las clases» del dibujo (`cal6`) no existen en la
// app: la tira solo trae los días con clases (un `?dia=` sin clases vuelve a hoy) y el horario llega ya leído, sin cargando ni error.

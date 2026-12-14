import { existsSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, esComputadora, visit } from './alumna-helpers';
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

// Sin foto: «Este día no hay clases», «Cargando las clases…» y «No pudimos cargar las clases» del dibujo (`cal6`) no existen en la
// app: la tira solo trae los días con clases (un `?dia=` sin clases vuelve a hoy) y el horario llega ya leído, sin cargando ni error.

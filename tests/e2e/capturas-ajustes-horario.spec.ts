import { readFileSync } from 'node:fs';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija } from './capturas-comun';
import { DUENA, visit } from './helpers';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_AJUSTES, 'Solo con CAPTURAS=1 y CAPTURAS_AJUSTES=1 (datos de Ajustes).');
test.setTimeout(240_000);

const RUTA = '/panel/ajustes/horario';
const SALIDA = 'fidelidad/ajustes';
const ALTO: Record<number, number> = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390, 768] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);
const datos = () => JSON.parse(readFileSync('tests/e2e/fixtures/ajustes.json', 'utf8')).seQueda as { fecha: string; weekday: number; turno: 'manana' | 'tarde'; hora: string };

/** La hora como la lee el botón: «6:00», sin AM ni PM. */
const horaDelBoton = (hora: string) => `${Number(hora.slice(0, 2)) % 12 || 12}:${hora.slice(3, 5)}`;

async function abrirTurno(page: Page, ancho: number, weekday: number, turno: 'manana' | 'tarde') {
  if (ancho < 1024) await page.locator(`[data-dia="${weekday}"]`).click();
  await page.locator(`[data-turno="${weekday}-${turno}"]:visible`).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  return page.getByRole('dialog');
}

/** Cada ancho del proyecto: la página, lo que la deja en su estado y la foto. */
async function fotoCon(page: Page, info: TestInfo, nombre: string, preparar: (ancho: number) => Promise<void> = async () => {}) {
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, RUTA);
    await preparar(ancho);
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, { fullPage: true });
  }
}

test.use({ storageState: DUENA });

/** «Más grande» en Cuenta: la letra de todo el panel (globals.css). */
const masGrande = (page: Page) => page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));

test('el horario y sus hojas', async ({ page }, info) => {
  const d = datos();
  await fotoCon(page, info, 'horario');
  await fotoCon(page, info, 'horario-hoja', async (a) => {
    await abrirTurno(page, a, 0, 'tarde');
  });
  await fotoCon(page, info, 'horario-hoja-nuevo', async (a) => {
    await abrirTurno(page, a, 5, 'tarde');
  });
  await fotoCon(page, info, 'horario-hoja-se-queda', async (a) => {
    const hoja = await abrirTurno(page, a, d.weekday, d.turno);
    await hoja.getByRole('button', { name: /^Agregar a / }).first().click();
    await hoja.getByRole('group', { name: /^Las horas de / }).last().getByRole('button', { name: new RegExp(`^${horaDelBoton(d.hora)}, la da `) }).click();
    await expect(hoja.getByText(/ya tiene alumnas: se queda igual\. Cámbiala desde Clases\.$/)).toBeVisible();
  });
  await fotoCon(page, info, 'horario-dias', async () => {
    await page.getByRole('button', { name: /^Las alumnas ven/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Más' }).click();
  });
  await fotoCon(page, info, 'horario-hoja-error', async (a) => {
    const hoja = await abrirTurno(page, a, 0, 'tarde');
    await hoja.getByRole('group', { name: /^Las horas de / }).first().locator('button[aria-pressed="false"]').first().click();
    await page.context().setOffline(true);
    await hoja.getByRole('button', { name: /^Guardar desde el / }).click();
    await expect(hoja.getByRole('alert')).toBeVisible();
    await page.context().setOffline(false);
  });
});

test('con «Más grande»: la pantalla, la hoja del turno y la de los días', async ({ page }, info) => {
  await fotoCon(page, info, 'horario-mas-grande', async () => masGrande(page));
  await fotoCon(page, info, 'horario-hoja-mas-grande', async (a) => {
    await masGrande(page);
    await abrirTurno(page, a, 0, 'tarde');
  });
  await fotoCon(page, info, 'horario-dias-mas-grande', async () => {
    await masGrande(page);
    await page.getByRole('button', { name: /^Las alumnas ven/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Más' }).click();
  });
});

test('guardar: el «Listo», la línea del cambio guardado y los días', async ({ page }, info) => {
  const ancho = info.project.name === 'telefono' ? 390 : info.project.name === 'computadora' ? 1280 : 0;
  test.skip(!ancho, 'Solo teléfono y computadora');
  await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
  await visit(page, RUTA);
  const hoja = await abrirTurno(page, ancho, 0, 'tarde');
  await hoja.getByRole('radiogroup', { name: 'Desde cuándo' }).getByRole('radio').nth(2).click();
  await hoja.getByRole('group', { name: /^Las horas de / }).first().locator('button[aria-pressed="false"]').first().click();
  await hoja.getByRole('button', { name: /^Guardar desde el / }).click();
  await expect(page.getByText(/^Listo\. El lunes en la tarde cambia desde el /)).toBeVisible();
  await fotoFija(page, `${SALIDA}/${ancho}/horario-listo.png`, { fullPage: true });
  await fotoCon(page, info, 'horario-con-cambio', async (a) => {
    if (a < 1024) await page.locator('[data-dia="0"]').click();
  });
  // Cuántos días ven, de verdad (esta base es solo de esta corrida).
  await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
  await visit(page, RUTA);
  await page.getByRole('button', { name: 'Las alumnas ven 7 días' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Más' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Dejarlo en 8 días' }).click();
  await expect(page.getByText('Listo. Las alumnas ya ven 8 días.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Las alumnas ven 8 días' })).toBeVisible();
  await fotoFija(page, `${SALIDA}/${ancho}/horario-dias-listo.png`, { fullPage: true });
});

// Al final: deja a las alumnas viendo 45 días, así que las tres fechas de la hoja son de otro mes y llevan su mes.
test('las fechas con mes caben en la pista, también con «Más grande»', async ({ page }, info) => {
  test.skip(anchosDe(info).length === 0, 'Solo teléfono y computadora');
  await visit(page, RUTA);
  await page.getByRole('button', { name: /^Las alumnas ven/ }).click();
  const dias = page.getByRole('dialog');
  while (!(await dias.getByText('45 días', { exact: true }).isVisible())) await dias.getByRole('button', { name: 'Más' }).click();
  await expect(dias.getByText(/^Con 45 días, reservan hasta el \S+ \d+ de \S+\.$/)).toBeVisible();
  await fotoFija(page, `${SALIDA}/${anchosDe(info)[0]}/horario-dias-con-mes.png`, { fullPage: true });
  await dias.getByRole('button', { name: 'Dejarlo en 45 días' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const cabe = async (a: number) => {
    // Miércoles: el día que más mide.
    const pista = (await abrirTurno(page, a, 2, 'tarde')).getByRole('radiogroup', { name: 'Desde cuándo' });
    await expect(pista.getByRole('radio').first()).toHaveText(/^Mié \d+ \S{3}$/);
    const sobra = await pista.evaluate((p) => {
      const caja = p.getBoundingClientRect();
      const hoja = p.closest('[role="dialog"]')!.getBoundingClientRect();
      const palabras = [...p.querySelectorAll('[role="radio"] > span:last-child')].map((e) => e.getBoundingClientRect());
      return caja.left < hoja.left || caja.right > hoja.right || palabras.some((r, i) => r.left < caja.left || r.right > caja.right || (i > 0 && r.left < palabras[i - 1].right));
    });
    expect(sobra, `a ${a}`).toBe(false);
  };
  await fotoCon(page, info, 'horario-hoja-con-mes', cabe);
  await fotoCon(page, info, 'horario-hoja-con-mes-mas-grande', async (a) => {
    await masGrande(page);
    await cabe(a);
  });
});

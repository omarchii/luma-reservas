import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, ANCHOS, NUEVA_CEL, NUEVA_COMPU, SIN_CLASES_CEL, SIN_CLASES_COMPU, abrirUnaClase, esComputadora, visit } from './alumna-helpers';

// Capturas de cada pantalla del 2c, para compararlas con referencia-2c (spec, sección 9, «Fidelidad»).
// Solo con CAPTURAS=1. Quedan en fidelidad/alumna/ (no va a git).
//
// Se corre sola (`... playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora capturas-2c`),
// con su propia base recién preparada (el servidor la prepara al arrancar). Dos cosas se gastan una vez por base, y las otras
// pruebas también las necesitan: el aviso de «sin clases» de Lucía (sin-clases.alumna.ts) y la primera reserva de «Nueva»
// (reservar.alumna.ts, con su pregunta de recordatorios). Si se corre junto con ellas, que sea en otra corrida.
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
// El servidor de desarrollo compila cada pantalla la primera vez que se abre.
test.setTimeout(120_000);

async function foto(page: Page, nombre: string) {
  // A que terminen las entradas (la hoja que sube, la ventana).
  await page.waitForTimeout(1500);
  const ancho = esComputadora(page) ? 'computadora' : 'celular';
  await page.screenshot({ path: `fidelidad/alumna/${ancho}/2c-${nombre}.png` });
  // ¿La hoja o ventana pide bajar para verla completa? Sin hoja en pantalla, evaluate esperaría hasta el límite: primero se cuenta.
  const hoja = page.getByRole('dialog');
  const baja = (await hoja.count()) ? await hoja.first().evaluate((el) => el.scrollHeight - el.clientHeight) : 0;
  if (baja > 2) console.log(`${ancho} · ${nombre}: hay que bajar ${baja} px`);
}

/** Elegir lugar: la hoja en celular, la columna «Tu reserva» en computadora. */
const panel = (page: Page) => (esComputadora(page) ? page.getByRole('complementary', { name: 'Tu reserva' }) : page.getByRole('dialog'));

test('sin cuenta', async ({ page }) => {
  await visit(page, '/');
  await foto(page, 'horario-sin-cuenta');
});

test.describe('con cuenta', () => {
  test.use({ storageState: ALUMNA });

  test('el horario y elegir lugar', async ({ page }) => {
    await visit(page, '/');
    await foto(page, 'horario-dia');
    await page.getByRole('button', { name: 'Ver la semana' }).filter({ visible: true }).click();
    await foto(page, 'horario-semana');
    await page.getByRole('button', { name: 'Ver el día' }).filter({ visible: true }).click();
    await abrirUnaClase(page);
    await foto(page, 'elegir-lugar');
  });
});

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`la primera reserva y sin clases (${ancho})`, () => {
    test('reserva hecha y lo que sigue', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      const page = await browser.newPage({ storageState: ancho === 'cel' ? NUEVA_CEL : NUEVA_COMPU, viewport: info.project.use.viewport, userAgent: info.project.use.userAgent, baseURL: info.project.use.baseURL });
      await page.addInitScript(() => Object.defineProperty(Notification, 'permission', { get: () => 'default' }));
      await visit(page, '/');
      await abrirUnaClase(page);
      await panel(page).getByRole('button', { name: /^Reservar el lugar \d+$/ }).click();
      await expect(page).toHaveURL(/\/hecha$/);
      await foto(page, 'reserva-hecha');
      if (esComputadora(page)) await page.getByRole('button', { name: 'Seguir en el horario' }).click();
      await expect(page.getByRole('dialog', { name: '¿Te recordamos tu clase?' })).toBeVisible();
      await foto(page, 'te-recordamos');
      if (!esComputadora(page)) {
        await page.getByRole('button', { name: 'Ahora no' }).click();
        await foto(page, 'pon-luma-en-tu-inicio');
      }
      await page.close();
    });

    test('sin clases', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      const page = await browser.newPage({ storageState: ancho === 'cel' ? SIN_CLASES_CEL : SIN_CLASES_COMPU, viewport: info.project.use.viewport, userAgent: info.project.use.userAgent, baseURL: info.project.use.baseURL });
      await visit(page, '/');
      await abrirUnaClase(page);
      await expect(page.getByRole('dialog', { name: /se acabaron|otra ronda/ })).toBeVisible();
      await foto(page, 'sin-clases-aviso');
      await page.getByRole('button', { name: 'Ahora no' }).click();
      await abrirUnaClase(page);
      await foto(page, 'sin-clases-despues');
      await page.close();
    });
  });
}

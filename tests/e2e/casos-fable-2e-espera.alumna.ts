import { expect, test, type Locator, type Page } from '@playwright/test';
import { ANCHOS, OFERTA_CEL, OFERTA_COMPU, visit } from './alumna-helpers';

// Casos de Fable del 2e-espera en el navegador: solo lo que la lógica no alcanza a cubrir (el reloj que corre en el
// aparato y la ✕ que se recuerda). Usan a Olga, la de los dos lugares liberados (scripts/e2e-prepare.ts: ofertas de 4
// horas). Este archivo corre antes que espera.alumna.ts y no cambia la base: aquí nadie toca «Tomar mi lugar», «No lo
// quiero» ni «Salir»; la ✕ solo escribe en la memoria de la pestaña.

const OTRO = 'Su cuenta es del otro ancho';
const HORA = 3_600_000;
const ventana = (page: Page) => page.getByRole('dialog', { name: /Se liberó tu/ });
const flota = (page: Page) => page.locator('[data-aviso-oferta]');
const relojes = (donde: Page | Locator) => donde.getByRole('timer').filter({ visible: true });
const cerrar = (page: Page) => ventana(page).getByRole('button', { name: 'Cerrar y decidir después' }).click();

/**
 * Los minutos que dice un reloj: «3 h 56 min», «2 h» o «Te quedan 3 horas 56 minutos para tomarlo» (con 100 minutos o
 * más, G25); «99:41», «27 min» o «Te quedan 27 minutos para tomarlo» por debajo.
 */
async function minutos(reloj: Locator): Promise<number> {
  const texto = `${(await reloj.getAttribute('aria-label')) ?? ''} ${(await reloj.textContent()) ?? ''}`;
  const h = /(\d+) h(?:oras?)?(?: (\d+) min)?/.exec(texto);
  if (h) return Number(h[1]) * 60 + Number(h[2] ?? 0);
  const m = /(\d+)(?::\d\d| min)/.exec(texto);
  return m ? Number(m[1]) : -1;
}

/** Las ofertas de prueba duran 4 horas y la corrida no llega a 2: a cualquier reloj le quedan entre 2 y 4 horas. */
async function leQuedaLoDelServidor(reloj: Locator) {
  await expect.poll(() => minutos(reloj)).toBeGreaterThan(120);
  expect(await minutos(reloj)).toBeLessThanOrEqual(240);
}

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Casos de Fable: su lugar liberado en el navegador (${ancho})`, () => {
    test.use({ storageState: ancho === 'cel' ? OFERTA_CEL : OFERTA_COMPU });

    // El reloj corre con la hora del servidor, no con la del aparato (lecturas 8 y 23). Con el celular cinco horas adelantado,
    // una cuenta hecha con su hora daría la oferta por vencida («Se acabó el tiempo»); con cinco horas de atraso le daría
    // nueve horas. En los dos casos tiene que decir lo mismo: lo que de verdad queda, en la ventana y en
    // Mis clases; y el aviso que flota en el horario (sin reloj, D-63) no da sus lugares por vencidos.
    for (const [como, horas] of [
      ['adelantado', 5],
      ['atrasado', -5],
    ] as const) {
      test(`con el reloj del aparato cinco horas ${como}, la ventana, el aviso del horario y Mis clases van con el tiempo del servidor`, async ({ page }, info) => {
        test.skip(info.project.name !== proyecto, OTRO);
        await page.clock.install({ time: new Date(Date.now() + horas * HORA) });
        await visit(page, '/');
        // El aparato sí trae la hora movida (si no, este caso no probaría nada).
        const desfase = (await page.evaluate(() => Date.now())) - Date.now();
        expect(Math.abs(desfase - horas * HORA)).toBeLessThan(60_000);
        await expect(ventana(page).getByText('Lista de espera · 1 de 2')).toBeVisible();
        const grande = relojes(ventana(page)).first();
        // El reloj ya corre en el aparato. Con 100 minutos o más el número dice horas y minutos (G25) y cambia una vez por
        // minuto; el aro sí baja con los segundos: con una oferta de 4 horas, una décima cada 5 s.
        const aro = grande.locator('circle').nth(1);
        const antes = await aro.getAttribute('stroke-dasharray');
        await expect.poll(() => aro.getAttribute('stroke-dasharray'), { timeout: 15_000 }).not.toBe(antes);
        await leQuedaLoDelServidor(grande);
        await expect(page.getByRole('heading', { name: 'Se acabó el tiempo.' })).toHaveCount(0);

        // Cierra las dos: sale el aviso que flota, por las dos, sin reloj.
        await cerrar(page);
        await cerrar(page);
        await expect(ventana(page)).toHaveCount(0);
        await expect(flota(page)).toContainText('Te esperan 2 lugares');
        await expect(relojes(page)).toHaveCount(0);

        // Mis clases: sus dos tarjetas, con el mismo tiempo.
        await visit(page, '/mis-clases');
        await expect(page.getByRole('button', { name: /^Tomar mi lugar/ }).filter({ visible: true })).toHaveCount(2);
        await expect(relojes(page)).toHaveCount(2);
        for (const reloj of await relojes(page).all()) await leQuedaLoDelServidor(reloj);
        await expect(page.getByText('Se acabó el tiempo')).toHaveCount(0);
      });
    }

    // «Se liberó tu lugar» sale sobre lo que esté viendo (lectura 13), no solo en el horario; y la ✕ se recuerda en toda
    // la visita (lecturas 13 y 26): no vuelve a salir en otra página ni al recargar, y al ir a Reservar sale, una vez, el aviso que flota (D-63).
    test('la ventana sale también en Paquetes y en Tu cuenta; cerrada con la ✕, no vuelve en otra página ni al recargar', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, '/cuenta');
      await expect(ventana(page).getByText('Lista de espera · 1 de 2')).toBeVisible();
      await visit(page, '/paquetes');
      await expect(ventana(page).getByText('Lista de espera · 1 de 2')).toBeVisible();
      await cerrar(page);
      await expect(ventana(page).getByText('Lista de espera', { exact: true })).toBeVisible();
      await cerrar(page);
      await expect(ventana(page)).toHaveCount(0);
      // En Paquetes no sale el aviso que flota: es del horario.
      await expect(flota(page)).toHaveCount(0);
      await visit(page, '/cuenta');
      await expect(page.getByRole('main')).toBeVisible();
      await expect(ventana(page)).toHaveCount(0);
      await visit(page, '/');
      await expect(flota(page)).toContainText('Te esperan 2 lugares');
      await expect(ventana(page)).toHaveCount(0);
      // Al recargar no se repite; sus lugares siguen en Mis clases.
      await page.reload();
      await expect(page.locator('main h1, main h2').first()).toBeVisible();
      await page.waitForTimeout(1500);
      await expect(flota(page)).toHaveCount(0);
      await expect(ventana(page)).toHaveCount(0);
    });
  });
}

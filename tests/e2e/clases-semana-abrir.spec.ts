import { expect, test, type Page } from '@playwright/test';
import { loQueNoRegreso, QUEDO_COMO_ESTABA } from '../../src/lib/panel/clases/semana';
import { fotoFija, ratonAfuera } from './capturas-comun';
import { DUENA, datosClases, enClases, visit } from './helpers';

// Abre de verdad los días de una semana, que las otras pruebas de Clases pueden esperar ver sin abrir: por eso va en su
// proyecto, `semana-abrir` (playwright.config.ts), cuando ya terminaron `computadora` y `telefono`.
const semana = (page: Page) => page.locator('[data-vista="semana"]');
const abrir = (page: Page) => semana(page).getByRole('button', { name: 'Abrir ya toda la semana' });
const deshacer = (page: Page) => page.getByRole('button', { name: 'Deshacer' });
const sinAbrir = (page: Page) => semana(page).locator('[data-dia]').filter({ hasText: 'Se abre el' });
const todas = (page: Page, cuales = semana(page).locator('[data-dia]')) => cuales.evaluateAll((els) => els.map((e) => e.getAttribute('data-dia') ?? ''));
/** Las fechas de esos días, cada una una vez (ver `semanaQuieta`). */
const fechas = async (page: Page, cuales?: ReturnType<typeof sinAbrir>) => [...new Set(await todas(page, cuales))];
const enUtc = (f: string) => new Date(`${f}T12:00:00Z`);
const mas = (f: string, k: number) => new Date(enUtc(f).getTime() + k * 86_400_000).toISOString().slice(0, 10);
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const elDia = (f: string) => `${DIAS[enUtc(f).getUTCDay()]} ${Number(f.slice(8))}`;
/** Lo que el navegador dijo como error o aviso en cada prueba (`beforeEach`), para el instrumento de `semanaQuieta`. */
const erroresDe = new WeakMap<Page, string[]>();

/**
 * Antes de contar: una sola semana, la pedida, con sus días una vez cada uno. Las cuentas de `porAbrir` son una foto del
 * momento (sin reintentos) y en la CI salió una vez con los días repetidos (CI 49201922836, 2026-12-13: 10 «Se abre el» en
 * una semana de a lo más 7 días; tras el «Deshacer» quedaban 5, quietos): con la foto doble, al final pedía el doble de lo
 * que hay. Por si vuelve después de esta espera, `fechas` cuenta cada fecha una vez.
 */
async function semanaQuieta(page: Page, lunes: string) {
  // Instrumento (la CI no sube trazas): si la primera foto no es una sola semana con cada día una vez, se escribe en el
  // registro con lo que el navegador dijo como error. Así, si vuelve, se sabe si eran dos semanas o días repetidos en una.
  const foto = await page.evaluate(() =>
    [...document.querySelectorAll('[data-vista="semana"]')].map((s) => ({
      semana: s.getAttribute('data-semana'),
      seVe: s.checkVisibility(),
      dias: [...s.querySelectorAll('[data-dia]')].map((d) => d.getAttribute('data-dia')),
    })),
  );
  if (foto.length !== 1 || new Set(foto[0].dias).size !== foto[0].dias.length) {
    console.log(`::warning::semana-abrir: la semana ${lunes} salió repetida antes de esperar: ${JSON.stringify({ hora: new Date().toISOString(), foto, errores: erroresDe.get(page) ?? [] })}`);
  }
  await expect(semana(page)).toHaveCount(1);
  await expect(semana(page)).toHaveAttribute('data-semana', lunes);
  await expect.poll(async () => { const f = await todas(page); return f.length >= 6 && f.length === new Set(f).size; }, { message: 'la semana trae sus 6 o 7 días, cada uno una vez' }).toBe(true);
}

/** Abre la semana por abrir y cuenta en la pantalla cómo está: qué días faltan, cuántos quedan después de lo armado, qué «Listo» toca y cuáles se quedan abiertos al deshacer. */
async function porAbrir(page: Page) {
  const d = datosClases();
  const { lunes } = d.semanaAbrir;
  // ¿Queda sin abrir algún día de la semana de antes? Cambia con el día en que corre.
  await visit(page, enClases({ semana: mas(lunes, -7) }));
  await semanaQuieta(page, mas(lunes, -7));
  const enMedio = (await fechas(page, sinAbrir(page))).length;
  await visit(page, enClases({ semana: lunes }));
  await expect(abrir(page)).toBeVisible();
  await semanaQuieta(page, lunes);
  const faltan = await fechas(page, sinAbrir(page));
  const seAbren = faltan.filter((f) => f <= d.armadoHasta);
  expect(seAbren.length, 'la semana de `semanaAbrir` trae días por abrir').toBeGreaterThan(0);
  const desde = seAbren[0];
  const hasta = (await fechas(page)).filter((f) => !faltan.includes(f) || seAbren.includes(f)).at(-1)!;
  const con = (f: string) => (desde.slice(5, 7) === hasta.slice(5, 7) ? elDia(f) : `${elDia(f)} de ${MESES[Number(f.slice(5, 7)) - 1]}`);
  const cuando = enMedio === 0 ? `hasta el ${elDia(hasta)}` : desde === hasta ? `el ${elDia(hasta)}` : `del ${con(desde)} al ${con(hasta)}`;
  const seQuedan = seAbren.filter((f) => d.semanaAbrir.seQuedan.includes(f));
  return { seQuedan, antes: faltan.length, despues: faltan.length - seAbren.length, listo: `Listo. Las alumnas ya pueden reservar ${cuando}.` };
}

/**
 * Abre la semana y la deshace: si todo regresó, «Listo, quedó como estaba.»; si un día se queda abierto, el cuadro «Quedó
 * como estaba, menos esto» lo nombra (`des8`) y se cierra con «Entendido». Aquí nadie cambia el horario: ninguna hora deja
 * de entrar. Devuelve cómo estaba antes.
 */
async function abrirYDeshacer(page: Page) {
  const semanaDeAntes = await porAbrir(page);
  const { antes, despues, listo, seQuedan } = semanaDeAntes;
  await abrir(page).click();
  await expect(page.getByText(listo, { exact: true })).toBeVisible();
  // Los días después de lo armado siguen diciendo «Se abre el …»: el servidor no los abre.
  await expect(sinAbrir(page)).toHaveCount(despues);
  await expect(abrir(page)).toHaveCount(0);
  await deshacer(page).click();
  if (seQuedan.length === 0) await expect(page.getByText(QUEDO_COMO_ESTABA, { exact: true })).toBeVisible();
  else {
    const cuadro = page.getByRole('dialog', { name: 'Quedó como estaba, menos esto' });
    for (const r of loQueNoRegreso({ siguenAbiertos: seQuedan, horasQueNoEntraron: [] })) {
      await expect(cuadro.getByText(r.titulo, { exact: true })).toBeVisible();
      await expect(cuadro.getByText(r.porque, { exact: true }).first()).toBeVisible();
    }
    // La foto del cuadro (`des8`), solo con las capturas de Clases: provocarlo pide abrir y deshacer de verdad, y que un día se
    // quede abierto (depende del día en que corre), así que va aquí y no en `capturas-clases-semana.spec.ts`.
    if (process.env.CAPTURAS && process.env.CAPTURAS_CLASES) {
      await page.setViewportSize({ width: 1280, height: 800 });
      await ratonAfuera(page);
      await fotoFija(page, 'fidelidad/clases/1280/deshecho.png', { fullPage: true });
    }
    await cuadro.getByRole('button', { name: 'Entendido' }).click();
    await expect(cuadro).toHaveCount(0);
  }
  await expect(sinAbrir(page)).toHaveCount(antes - seQuedan.length);
  return semanaDeAntes;
}

/** Lo que se guarda llega al servidor y su respuesta se pierde. */
async function perderRespuestas(page: Page, alPerderla: () => Promise<void> = async () => {}) {
  await page.route('**/panel/clases**', async (r) => {
    if (r.request().method() !== 'POST') return r.continue();
    await r.fetch();
    await alPerderla();
    await r.abort();
  });
}

test.describe.serial('Gerencia abre la semana', () => {
  test.use({ storageState: DUENA });
  // Gasta estado (abre días de la base): un reintento encontraría la semana ya abierta.
  test.describe.configure({ retries: 0 });
  // Para el instrumento de `semanaQuieta`: los errores y avisos del navegador (llaves repetidas, hidratación).
  test.beforeEach(({ page }) => {
    const errores: string[] = [];
    erroresDe.set(page, errores);
    page.on('console', (m) => void ((m.type() === 'error' || m.type() === 'warning') && errores.push(m.text().slice(0, 300))));
    page.on('pageerror', (e) => void errores.push(`pageerror: ${e.message.slice(0, 300)}`));
  });

  test('sin red: lo dice y la semana se queda como estaba', async ({ page }) => {
    const { antes } = await porAbrir(page);
    await page.route('**/panel/clases**', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()));
    // Después del error vuelve a leer: se cuenta con lo que ya contestó el servidor.
    const relectura = page.waitForResponse((r) => r.request().method() === 'GET' && r.url().includes('/panel/clases'));
    await abrir(page).click();
    await expect(page.getByText('No se pudo abrir. Revisa tu internet y vuelve a intentar.')).toBeVisible();
    await (await relectura).finished();
    await expect(abrir(page)).toBeEnabled();
    await expect(sinAbrir(page)).toHaveCount(antes);
    await expect(page.getByText(/^Listo\./)).toHaveCount(0);
  });

  test('«Abrir ya toda la semana» y «Deshacer»', async ({ page }) => {
    // La primera vez, un día con reservas o con alguien en su lista de espera se queda abierto y el aviso lo dice (cuál depende
    // del día en que corre); abierto ese, la segunda deja la semana como estaba.
    const { seQuedan } = await abrirYDeshacer(page);
    if (seQuedan.length > 0) expect((await abrirYDeshacer(page)).seQuedan).toEqual([]);
  });

  test('si se pierde la respuesta de «Deshacer», lo dice y la semana sale como quedó', async ({ page }) => {
    const { antes, despues, listo, seQuedan } = await porAbrir(page);
    await abrir(page).click();
    await expect(page.getByText(listo, { exact: true })).toBeVisible();
    await expect(sinAbrir(page)).toHaveCount(despues);
    await perderRespuestas(page);
    await deshacer(page).click();
    await expect(page.getByText('No pudimos conectar. Revisa tu internet e intenta de nuevo.')).toBeVisible();
    await expect(sinAbrir(page)).toHaveCount(antes - seQuedan.length);
  });

  // Al final: sin la respuesta no hay «Deshacer», así que la semana se queda abierta.
  test('si se fue el internet justo al abrir, volver a intentar es «Listo» y no un error', async ({ page, context }) => {
    const { antes, despues, listo } = await porAbrir(page);
    // Al volver la red, la pantalla pregunta si el servidor contesta y, si sí, se vuelve a leer sola (y ya no habría qué
    // reintentar): aquí no le contesta hasta que se vuelve a tocar.
    let volvio = false;
    let preguntoYa = () => {};
    const pregunto = new Promise<void>((si) => (preguntoYa = si));
    await page.route('**/api/salud', async (r) => {
      await r.abort();
      if (volvio) preguntoYa();
    });
    await perderRespuestas(page, () => context.setOffline(true));
    try {
      await abrir(page).click();
      await expect(page.getByText('No se pudo abrir. Revisa tu internet y vuelve a intentar.')).toBeVisible();
      await expect(sinAbrir(page)).toHaveCount(antes); // sin internet no vuelve a leer
    } finally {
      await page.unroute('**/panel/clases**');
      volvio = true;
      await context.setOffline(false);
    }
    await pregunto;
    await expect(sinAbrir(page)).toHaveCount(antes);
    await page.unroute('**/api/salud');
    await abrir(page).click();
    await expect(page.getByText(listo, { exact: true })).toBeVisible();
    await expect(sinAbrir(page)).toHaveCount(despues);
    await expect(page.getByText(/No se pudo abrir|aún no tiene clases/)).toHaveCount(0);
    await expect(deshacer(page)).toHaveCount(0);
  });
});

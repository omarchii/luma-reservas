import { expect, test, type Locator, type Page, type Request } from '@playwright/test';
import { CLASES_E2E, DUENA, datosClases, enClases, revisarAccesibilidad, visit } from './helpers';

// Mover una clase y cambiar de coach (plan de Hoy y Clases, B11), en el día `cambios`: la de las 6:00 PM se mueve a las
// 12:00 PM y la de las 7:00 PM pasa a Yuridia (`CLASES_E2E.coachNueva`, sin cuenta). Las dos son de Andrea (sin cuenta) y no
// tienen alumnas: no le llega aviso a nadie. Lo que guarda regresa al final, aunque la prueba falle (`dejarComoEstaba`). Los
// proyectos comparten la base: todo corre solo en `computadora` y el celular se ve aquí con `setViewportSize`.
test.use({ storageState: DUENA });
test.beforeEach(({}, info) => test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora (el celular, con setViewportSize).'));

const CELULAR = { width: 390, height: 844 };
const nueva = CLASES_E2E.coachNueva;
const MOVER = { opcion: 'Mover la clase', titulo: 'Mover la clase', salir: 'No, dejarla donde está' };
const COACH = { opcion: 'Cambiar de coach', titulo: '¿Quién da la clase?', salir: 'No, dejarla como está' };
type Cual = typeof MOVER;

/** Los tres puntos: en computadora, el menú chico; en celular, la hoja «La clase de las …» (B5). Espera a que la hoja ya haya leído. */
async function tocar(page: Page, que: Cual) {
  await page.getByRole('button', { name: 'Más opciones de la clase' }).click();
  await page
    .getByRole('menuitem', { name: que.opcion })
    .or(page.getByRole('dialog', { name: /^La clase de las? / }).getByRole('button', { name: que.opcion }))
    .click();
  const h = page.getByRole('dialog', { name: que.titulo });
  await expect(h).toBeVisible();
  await expect(h.getByRole('status')).toHaveCount(0);
  return h;
}
async function abrir(page: Page, que: Cual, c: { dia: string; id: string }) {
  await visit(page, enClases({ dia: c.dia, clase: c.id }));
  return tocar(page, que);
}
/**
 * Con alumnas a las que les llega el aviso (con lugar o en la fila), «No, dejarla…» y sin ✕; si no, la ✕ y sin el «No»
 * (D-69; crítica 1, 2026-12-15). Las clases del día `cambios` no tienen alumnas.
 */
async function salir(h: Locator, que: Cual, conAlumnas = false) {
  const equis = h.getByRole('button', { name: 'Cerrar', exact: true });
  const no = h.getByRole('button', { name: que.salir });
  await expect(conAlumnas ? equis : no).toHaveCount(0);
  await (conAlumnas ? no : equis).click();
  await expect(h).toBeHidden();
}
const unaHora = (h: Locator, hora: string) => h.getByRole('radio', { name: hora, exact: true });
const una = (h: Locator, coach: string) => h.getByRole('radio', { name: new RegExp(`^${coach}, `) });
/** El renglón no se parte: 14 de letra a 1.35. */
const enUnRenglon = async (l: Locator) => expect((await l.boundingBox())!.height).toBeLessThan(24);
/** Solo la acción que guarda (leer también es un POST). */
const esMover = (r: Request) => r.method() === 'POST' && r.headers()['next-action'] !== undefined && (r.postData() ?? '').includes('"time"');

/** La de las 6:00 PM a su hora y la de las 7:00 PM a la suya con Andrea. Al final se vuelve a leer: si no quedó, la prueba falla. */
async function dejarComoEstaba(page: Page) {
  const { mover, coach } = datosClases().cambios;
  for (const [c, hora] of [
    [mover, '6:00 PM'],
    [coach, '7:00 PM'],
  ] as const) {
    const enSuHora = (h: Locator) => h.getByRole('img', { name: `Ahora es a las ${hora}` });
    const h = await abrir(page, MOVER, c);
    if (await enSuHora(h).isVisible()) {
      await salir(h, MOVER);
      continue;
    }
    await unaHora(h, hora).click();
    await h.getByRole('button', { name: `Mover a las ${hora}` }).click();
    await expect(h).toBeHidden();
    const otra = await abrir(page, MOVER, c);
    await expect(enSuHora(otra)).toBeVisible();
    await salir(otra, MOVER);
  }
  const conAndrea = (h: Locator) => h.getByText(/ a las 7:00 PM · la da Andrea$/);
  const h = await abrir(page, COACH, coach);
  if (await conAndrea(h).isVisible()) return salir(h, COACH);
  await una(h, 'Andrea').click();
  await h.getByRole('button', { name: 'Dejarle la clase a Andrea' }).click();
  await expect(h).toBeHidden();
  const otra = await abrir(page, COACH, coach);
  await expect(conAndrea(otra)).toBeVisible();
  await salir(otra, COACH);
}

for (const ancho of ['computadora', 'celular'] as const) {
  test(`mover: la tira del día, las tachadas y el cambio en grande (${ancho})`, async ({ page }) => {
    if (ancho === 'celular') await page.setViewportSize(CELULAR);
    const h = await abrir(page, MOVER, datosClases().cambios.mover);
    // La tira (bloque 8, punto 10): las 16 horas; tachadas, con su motivo, la que tiene hoy y la que tiene clase.
    await expect(h.getByRole('radiogroup', { name: 'Hora nueva' }).getByRole('radio')).toHaveCount(16);
    await expect(h.getByRole('radio', { name: '7:00 PM, ya hay clase' })).toBeDisabled();
    await expect(h.getByRole('radio', { name: '7:00 PM, ya hay clase' })).toHaveAttribute('title', 'Ya hay clase');
    await expect(h.getByRole('radio', { name: '6:00 PM, es la hora que tiene hoy' })).toBeDisabled();
    // Sin alumnas a quienes avisar: con ✕ y sin «No, dejarla donde está» (D-69; crítica 1, 2026-12-15).
    await expect(h.getByRole('button', { name: 'Cerrar', exact: true })).toHaveCount(1);
    await expect(h.getByRole('button', { name: MOVER.salir })).toHaveCount(0);
    // Bajo el título, solo en computadora.
    const bajo = h.getByText('con Andrea', { exact: true });
    if (ancho === 'celular') await expect(bajo).toHaveCount(0);
    else await expect(bajo).toBeVisible();
    await expect(h.getByRole('img', { name: 'Ahora es a las 6:00 PM' })).toBeVisible();
    await expect(h.getByRole('button', { name: 'Elige la hora' })).toBeDisabled();
    await unaHora(h, '12:00 PM').click();
    await expect(h.getByRole('img', { name: 'De las 6:00 PM a las 12:00 PM' })).toBeVisible();
    await expect(h.getByRole('button', { name: 'Mover a las 12:00 PM' })).toBeEnabled();
    // Un solo renglón: Andrea no tiene cuenta (no le llega el aviso) y toma el lugar del de siempre.
    await enUnRenglon(h.getByText('Andrea no tiene cuenta: avísale tú.'));
    await expect(h.getByText('Tachadas, las horas que ya tienen clase.')).toHaveCount(0);
    await expect(h.getByText(/su lugar/)).toHaveCount(0);
    await revisarAccesibilidad(page);
    await salir(h, MOVER);
    // Al volver a abrir, sin lo elegido.
    const otra = await tocar(page, MOVER);
    await expect(otra.getByRole('button', { name: 'Elige la hora' })).toBeDisabled();
    await salir(otra, MOVER);
  });

  test(`cambiar de coach: quién puede y el botón con su nombre (${ancho})`, async ({ page }) => {
    if (ancho === 'celular') await page.setViewportSize(CELULAR);
    const h = await abrir(page, COACH, datosClases().cambios.coach);
    await expect(una(h, 'Andrea')).toHaveCount(0);
    await expect(h.getByRole('button', { name: 'Elige quién la da' })).toBeDisabled();
    // Un solo renglón de apoyo (bloque 8): quién sigue después y, si la elegida no tiene cuenta, eso en su lugar.
    await enUnRenglon(h.getByText(/^(Solo esta clase; después sigue .+|Es solo esta vez; el horario fijo va en Ajustes)\.$/));
    await una(h, nueva).click();
    await expect(h.getByRole('button', { name: `Dejarle la clase a ${nueva}` })).toBeEnabled();
    await enUnRenglon(h.getByText(`${nueva} no tiene cuenta: avísale tú.`));
    await expect(h.getByText(/después sigue|Es solo esta vez/)).toHaveCount(0);
    await expect(h.getByText(/avisamos/)).toHaveCount(0);
    // Sin alumnas a quienes avisar: con ✕ y sin «No, dejarla como está» (D-69; crítica 1, 2026-12-15).
    await expect(h.getByRole('button', { name: 'Cerrar', exact: true })).toHaveCount(1);
    await expect(h.getByRole('button', { name: COACH.salir })).toHaveCount(0);
    // Bajo el título, solo en computadora (D-52).
    const bajo = h.getByText(/ a las 7:00 PM · la da Andrea$/);
    if (ancho === 'celular') await expect(bajo).toHaveCount(0);
    else await expect(bajo).toBeVisible();
    await revisarAccesibilidad(page);
    await salir(h, COACH);
  });

  test(`con alumnas: qué pasa con su lugar, el renglón en uno (${ancho})`, async ({ page }) => {
    if (ancho === 'celular') await page.setViewportSize(CELULAR);
    // La llena del día `reservar`: aquí solo se mira.
    const { llena } = datosClases().reservar;
    const m = await abrir(page, MOVER, llena);
    // Es de Andrea, sin cuenta: su renglón toma el lugar de «Conservan su lugar…» (un solo renglón, bloque 8, punto 13).
    await enUnRenglon(m.getByText('Andrea no tiene cuenta: avísale tú.'));
    await expect(m.getByText('Conservan su lugar o cancelan sin costo.')).toHaveCount(0);
    await salir(m, MOVER, true); // la llena tiene alumnas: «No» y sin ✕
    // Cambiar de coach no habla de las alumnas (lo dice el «Listo»): un solo renglón, quién sigue después.
    const c = await tocar(page, COACH);
    await expect(c.getByText(/avisamos|su lugar/)).toHaveCount(0);
    await enUnRenglon(c.getByText(/^(Solo esta clase; después sigue .+|Es solo esta vez; el horario fijo va en Ajustes)\.$/));
    await salir(c, COACH, true);
  });
}

test('sin internet: el error va solo y lo elegido se queda', async ({ page, context }) => {
  const h = await abrir(page, MOVER, datosClases().cambios.mover);
  await unaHora(h, '12:00 PM').click();
  await context.setOffline(true);
  try {
    await h.getByRole('button', { name: 'Mover a las 12:00 PM' }).click();
    await expect(h.getByRole('alert')).toHaveText('No se pudo mover. Vuelve a intentar.');
  } finally {
    await context.setOffline(false);
  }
  // El error toma el lugar del único renglón.
  await expect(h.getByText('Andrea no tiene cuenta: avísale tú.')).toHaveCount(0);
  await expect(unaHora(h, '12:00 PM')).toBeChecked();
  await salir(h, MOVER);
});

test('mientras guarda no se toca dos veces; si la cierran, el resultado sale en un aviso', async ({ page }) => {
  const h = await abrir(page, MOVER, datosClases().cambios.mover);
  await unaHora(h, '12:00 PM').click();
  // Lo que se manda se detiene aquí y nunca llega al servidor: la clase no se mueve.
  let envios = 0;
  let soltar = () => {};
  const detenido = new Promise<void>((listo) => {
    soltar = listo;
  });
  await page.route('**/panel/clases**', async (route) => {
    if (!esMover(route.request())) return route.fallback();
    envios += 1;
    await detenido;
    await route.abort('internetdisconnected');
  });
  await h.getByRole('button', { name: 'Mover a las 12:00 PM' }).evaluate((b: HTMLButtonElement) => {
    b.click();
    b.click();
  });
  await expect(h.getByRole('button', { name: 'Moviendo…' })).toHaveAttribute('aria-busy', 'true');
  // Sin alumnas: ni ✕ ni «No, dejarla donde está» mientras guarda (D-69; crítica 1, 2026-12-15).
  await expect(h.getByRole('button', { name: MOVER.salir })).toHaveCount(0);
  await expect(h.getByRole('button', { name: 'Cerrar', exact: true })).toHaveCount(0);
  // Está `aria-disabled` mientras guarda: `click()` esperaría a que se pudiera tocar.
  await unaHora(h, '1:00 PM').dispatchEvent('click');
  await expect(unaHora(h, '12:00 PM')).toBeChecked();
  // Mientras guarda no hay ✕: se cierra con Esc (o tocando afuera).
  await page.keyboard.press('Escape');
  await expect(h).toBeHidden();
  soltar();
  await expect(page.getByText('No se pudo mover la clase de las 6:00 PM. Revisa tu internet y vuelve a intentar.')).toBeVisible();
  expect(envios).toBe(1);
});

test.describe('de verdad', () => {
  test.describe.configure({ mode: 'serial' });
  test.afterEach(async ({ page }, info) => {
    if (info.project.name !== 'computadora') return;
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.setViewportSize({ width: 1280, height: 800 });
    await dejarComoEstaba(page);
  });

  test('se mueve y la clase lo dice', async ({ page }) => {
    const h = await abrir(page, MOVER, datosClases().cambios.mover);
    await unaHora(h, '12:00 PM').click();
    await h.getByRole('button', { name: 'Mover a las 12:00 PM' }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText('Listo. La clase pasó a las 12:00 PM.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Deshacer' })).toHaveCount(0);
    await expect(page.locator('[data-vista="clase"]').getByText(/12:00/).first()).toBeVisible();
  });

  test('si se guardó pero la respuesta se perdió, al repetir dice «Listo»', async ({ page }) => {
    const h = await abrir(page, MOVER, datosClases().cambios.mover);
    await unaHora(h, '12:00 PM').click();
    let envios = 0;
    await page.route('**/panel/clases**', async (route) => {
      if (!esMover(route.request())) return route.fallback();
      envios += 1;
      if (envios > 1) return route.fallback();
      // Llega al servidor y se guarda; lo que se pierde es la respuesta.
      await route.fetch();
      await route.abort('internetdisconnected');
    });
    await h.getByRole('button', { name: 'Mover a las 12:00 PM' }).click();
    await expect(h.getByRole('alert')).toHaveText('No se pudo mover. Vuelve a intentar.');
    await h.getByRole('button', { name: 'Mover a las 12:00 PM' }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText('Listo. La clase pasó a las 12:00 PM.')).toBeVisible();
    expect(envios).toBe(2);
  });

  test('si se guardó, la respuesta se perdió y cierran sin repetir, la pantalla de atrás se pone al día', async ({ page }) => {
    const h = await abrir(page, MOVER, datosClases().cambios.mover);
    await unaHora(h, '12:00 PM').click();
    await page.route('**/panel/clases**', async (route) => {
      if (!esMover(route.request())) return route.fallback();
      await route.fetch();
      await route.abort('internetdisconnected');
    });
    await h.getByRole('button', { name: 'Mover a las 12:00 PM' }).click();
    await expect(h.getByRole('alert')).toBeVisible();
    await salir(h, MOVER);
    await expect(page.locator('[data-vista="clase"]').getByText(/12:00/).first()).toBeVisible();
  });

  test('si otra persona la movió con la pantalla abierta, la hoja sale con la hora de ahora y, al cerrarla, la de atrás también', async ({ page, context }) => {
    const c = datosClases().cambios.mover;
    await visit(page, enClases({ dia: c.dia, clase: c.id }));
    const otra = await context.newPage();
    const o = await abrir(otra, MOVER, c);
    await unaHora(o, '12:00 PM').click();
    await o.getByRole('button', { name: 'Mover a las 12:00 PM' }).click();
    await expect(o).toBeHidden();
    await otra.close();
    const h = await tocar(page, MOVER);
    await expect(h.getByRole('img', { name: 'Ahora es a las 12:00 PM' })).toBeVisible();
    await expect(unaHora(h, '6:00 PM')).toBeEnabled();
    await salir(h, MOVER);
    // Sin recargar.
    await expect(page.locator('[data-vista="clase"]').getByText(/12:00/).first()).toBeVisible();
  });

  test('si otra clase toma esa hora mientras se elige: el error va solo, se tacha y se suelta', async ({ page, context }) => {
    const { mover, coach } = datosClases().cambios;
    const h = await abrir(page, MOVER, coach);
    await unaHora(h, '12:00 PM').click();
    const otra = await context.newPage();
    const o = await abrir(otra, MOVER, mover);
    await unaHora(o, '12:00 PM').click();
    await o.getByRole('button', { name: 'Mover a las 12:00 PM' }).click();
    await expect(o).toBeHidden();
    await otra.close();
    await h.getByRole('button', { name: 'Mover a las 12:00 PM' }).click();
    await expect(h.getByRole('alert')).toHaveText('A esa hora ya hay otra clase.');
    await expect(h.getByRole('radio', { name: '12:00 PM, ya hay clase' })).toBeDisabled();
    await expect(h.getByRole('button', { name: 'Elige la hora' })).toBeFocused();
    await salir(h, MOVER);
  });

  test('cambiar de coach: se queda con Yuridia', async ({ page }) => {
    const h = await abrir(page, COACH, datosClases().cambios.coach);
    await una(h, nueva).click();
    await h.getByRole('button', { name: `Dejarle la clase a ${nueva}` }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText(`Listo. El ${datosClases().cambios.nombre} a las 7:00 PM da la clase ${nueva}.`)).toBeVisible();
    await expect(page.locator('[data-vista="clase"]').getByText(new RegExp(nueva)).first()).toBeVisible();
  });
});

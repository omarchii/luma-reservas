import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { ANCHOS, aireDelError, auth2d, avisoArriba, datos17, esComputadora, lugarDelAviso, reservasDe, revisarAccesibilidad, visit } from './alumna-helpers';

// Mis clases (2d, tarea 12). Cada ancho tiene su alumna (`misclases-cel`, `misclases-compu`; scripts/e2e-prepare.ts):
// paquete de 12, dos clases a más de 6 horas el mismo día y una que empieza en unas 3 horas (su próxima). El archivo se
// corre entero y en orden (`workers: 1`): la 13 y la 17 suman sus pruebas al final y cuentan con lo que dejaron estas.

const SIN_INTERNET = 'Parece que no hay internet. Revisa tu conexión y vuelve a intentar.';
const paquete = (page: Page) => (esComputadora(page) ? page.getByRole('complementary', { name: 'Tu paquete' }) : page.getByRole('region', { name: 'Tu paquete' }));

/** Abre «Tu clase» de la última clase a tiempo (la alumna tiene dos a más de 6 horas). */
async function abrirTuClase(page: Page) {
  if (esComputadora(page)) await page.getByRole('link', { name: /^Cambiar tu clase del? / }).last().click();
  else await page.getByRole('main').getByRole('link', { name: /^(Toca para cambiar|.+ · \d+:\d\d [AP]M)/ }).last().click();
  await expect(page).toHaveURL(/\/mis-clases\?clase=/);
  const hoja = page.getByRole('dialog');
  await expect(hoja.getByText('Tu clase.')).toBeVisible();
  return hoja;
}

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Mis clases (${ancho})`, () => {
    test.use({ storageState: auth2d(`misclases-${ancho}`) });
    const suAncho = (nombre: string) => test.skip(nombre !== proyecto, 'Su cuenta es del otro ancho');

    test('sus clases, su paquete y Tu camino', async ({ page }, info) => {
      suAncho(info.project.name);
      await visit(page, '/mis-clases');
      await expect(page.getByRole('heading', { level: 1, name: 'Mis clases' })).toBeAttached();
      if (!esComputadora(page)) {
        await expect(page.getByText('Tu próxima clase')).toBeVisible();
        // A9 del C8: la liga dice de cuál clase (el día y la hora), además de lo que se ve.
        await expect(page.getByRole('link', { name: /^Toca para cambiarla o cancelarla/ })).toHaveAccessibleName(
          // «de hoy, martes 8» y «de mañana, …»; si no, «del jueves 10» (m4 de la revisión).
          /^Toca para cambiarla o cancelarla: tu clase (de hoy, |de mañana, |del )[a-záéíóú]+ \d+ a las? \d{1,2}:\d\d [AP]M$/,
        );
      } else {
        // En computadora, «Cambiar» y «Cancelar» de cada boleto dicen lo mismo (`claseDe`).
        const cuando = String.raw`tu clase (de hoy, |de mañana, |del )[a-záéíóú]+ \d+ a las? \d{1,2}:\d\d [AP]M$`;
        await expect(page.getByRole('link', { name: /^Cambiar tu clase/ }).first()).toHaveAccessibleName(new RegExp(`^Cambiar ${cuando}`));
        await expect(page.getByRole('link', { name: /^Cancelar tu clase/ }).first()).toHaveAccessibleName(new RegExp(`^Cancelar ${cuando}`));
      }
      await expect(paquete(page).getByText(/^(clases? te queda|una clase por día)/).first()).toBeVisible();
      await expect(page.getByText('Faltan menos de 6 horas').filter({ visible: true }).first()).toBeVisible();
      await expect(page.getByRole('img', { name: /clases? de 100$/ }).filter({ visible: true })).toBeVisible();
      await expect(page.getByRole('link', { name: /Ver mi camino/ }).filter({ visible: true })).toHaveAttribute('href', '/mis-clases/camino');
      await revisarAccesibilidad(page);
    });

    test('cambiar de lugar: el botón sale al elegir otro, y el aviso de «listo»', async ({ page }, info) => {
      suAncho(info.project.name);
      await visit(page, '/mis-clases');
      const hoja = await abrirTuClase(page);
      await expect(hoja.getByRole('button', { name: /^Cambiar al lugar/ })).toHaveCount(0);
      await expect(hoja.getByRole('button', { name: /, el tuyo$/ })).toHaveCount(1);
      await hoja.getByRole('button', { name: /, libre$/ }).first().click();
      await expect(hoja.getByRole('button', { name: /, el nuevo$/ })).toHaveCount(1);
      await expect(hoja.getByRole('button', { name: /, el que tienes$/ })).toHaveCount(1);
      await revisarAccesibilidad(page);
      await hoja.getByRole('button', { name: /^Cambiar al lugar \d+$/ }).click();
      // El contenedor `status` no ocupa lugar (aviso-listo.tsx): se mira el aviso, que va dentro y lo lee el lector.
      const listo = /^Listo: ahora tienes el lugar \d+\.$/;
      await expect(page.getByRole('status').filter({ hasText: listo })).toHaveCount(1);
      const aviso = page.locator('[data-aviso]').filter({ hasText: listo });
      await expect(aviso).toBeVisible();
      await expect(page).toHaveURL(/\/mis-clases$/);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      // Arriba, bajo la cabecera y sin taparla, como todos los avisos (D-60).
      await avisoArriba(page);
      // Se va solo a los 6 segundos.
      await expect(aviso).toHaveCount(0, { timeout: 10_000 });
    });

    test('sin internet al cambiar de lugar: el aviso a 16 px del botón (H15)', async ({ page, context }, info) => {
      suAncho(info.project.name);
      await visit(page, '/mis-clases');
      const hoja = await abrirTuClase(page);
      await hoja.getByRole('button', { name: /, libre$/ }).first().click();
      await context.setOffline(true);
      try {
        await hoja.getByRole('button', { name: /^Cambiar al lugar/ }).click();
        const error = hoja.getByRole('alert').filter({ hasText: SIN_INTERNET });
        await expect(error).toBeVisible();
        expect((await aireDelError(error)).arriba).toBe(16);
      } finally {
        await context.setOffline(false);
      }
    });

    test('le ganan el lugar: sigue en el suyo y puede elegir otro (H8)', async ({ page }, info) => {
      suAncho(info.project.name);
      const { ocupado } = datos17().tuClase[ancho];
      await visit(page, '/mis-clases');
      const hoja = await abrirTuClase(page);
      const suyo = (await hoja.getByRole('button', { name: /, el tuyo$/ }).getAttribute('aria-label'))!.match(/Reformer (\d+)/)![1];
      const libre = hoja.getByRole('button', { name: /, libre$/ }).first();
      const pedido = (await libre.getAttribute('aria-label'))!.match(/Reformer (\d+)/)![1];
      await libre.click();
      // Lo que manda «Cambiar al lugar» va con el reformer que ya tiene otra alumna, como si se lo hubieran ganado mientras lo veía.
      let cambiado = false;
      await page.route('**/mis-clases*', async (route) => {
        const r = route.request();
        if (r.method() !== 'POST' || !r.headers()['next-action']) return route.fallback();
        const post = r.postData()!;
        cambiado ||= /"reformerId":"[0-9a-f-]{36}"/.test(post);
        await route.continue({ postData: post.replace(/"reformerId":"[0-9a-f-]{36}"/, `"reformerId":"${ocupado}"`) });
      });
      await hoja.getByRole('button', { name: `Cambiar al lugar ${pedido}` }).click();
      await expect(hoja.getByText(`Alguien acaba de tomar el lugar ${pedido}.`)).toBeVisible();
      await expect(hoja.getByText(`Sigues en el ${suyo}; puedes elegir otro.`)).toBeVisible();
      expect(cambiado).toBe(true);
      await page.unrouteAll();
      // No cambió nada: sigue en el suyo, sin aviso de «listo» y con la hoja abierta.
      await expect(hoja.getByRole('button', { name: `Reformer ${suyo}, el tuyo` })).toBeVisible();
      await expect(page.locator('[data-aviso]')).toHaveCount(0);
      await revisarAccesibilidad(page);
    });

    test('una dirección que ya no aplica solo enseña la pantalla', async ({ page }, info) => {
      suAncho(info.project.name);
      await visit(page, '/mis-clases?quitar=pausa');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await visit(page, '/mis-clases?clase=no-existe');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    });
  });
}

// Cancelar (tarea 13, H9). «a tiempo» cancela la última de las dos a tiempo; le quedan una a tiempo y la de menos de
// 6 horas, que cancela la tarea 17. Las demás pruebas de aquí no cancelan nada.

/** Abre la ventana de la última clase a tiempo: en computadora con «Cancelar»; en celular desde «Tu clase». */
async function abrirCancelar(page: Page) {
  if (esComputadora(page)) await page.getByRole('link', { name: /^Cancelar tu clase del? / }).last().click();
  else await (await abrirTuClase(page)).getByRole('link', { name: 'Cancelar la clase' }).click();
  await expect(page).toHaveURL(/\/mis-clases\?cancelar=/);
  const ventana = page.getByRole('dialog');
  await expect(ventana.getByRole('heading', { name: /^¿(Cancelar tu clase|Quieres cancelarla)\?$/ })).toBeVisible();
  return ventana;
}

/** El id de la reserva que la pantalla abre: `?cancelar=` o `?clase=`. */
const idDe = (url: string) => new URL(url, 'http://x').searchParams.get('cancelar') ?? new URL(url, 'http://x').searchParams.get('clase');

/** La reserva de su próxima clase, la de menos de 6 horas. */
async function idDeLaTarde(page: Page) {
  const liga = esComputadora(page) ? page.getByRole('link', { name: /^Cancelar tu clase del? / }).first() : page.getByRole('link', { name: /^Toca para cambiarla o cancelarla/ });
  return idDe((await liga.getAttribute('href'))!)!;
}

/**
 * Lo que manda «Sí, cancelar» va con otra reserva: `cambia(postData)`. Así se prueba lo que contesta el servidor de
 * verdad sin mover su reloj (el «ya es tarde» de la lectura 1) ni cancelar la clase de la ventana.
 */
async function otraReserva(page: Page, de: string, a: string) {
  const vistas: boolean[] = [];
  await page.route('**/mis-clases*', async (route) => {
    const r = route.request();
    if (r.method() !== 'POST' || !r.headers()['next-action']) return route.fallback();
    vistas.push(r.postData()!.includes(de));
    await route.continue({ postData: r.postData()!.replaceAll(de, a) });
  });
  /** Si la acción no lleva la reserva tal cual (cambió su forma), la prueba no probaría nada: que lo diga. */
  return () => expect(vistas, 'la acción de cancelar lleva la reserva de la ventana').toEqual([true]);
}

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Cancelar (${ancho})`, () => {
    test.use({ storageState: auth2d(`misclases-${ancho}`) });
    const suAncho = (nombre: string) => test.skip(nombre !== proyecto, 'Su cuenta es del otro ancho');

    test('a tiempo: «Estás a tiempo», un renglón y el aviso arriba al cancelar', async ({ page, context }, info) => {
      suAncho(info.project.name);
      await visit(page, '/mis-clases');
      const antes = esComputadora(page) ? await page.getByRole('link', { name: /^Cancelar tu clase del? / }).count() : 0;
      const ventana = await abrirCancelar(page);
      await expect(ventana.getByText('Estás a tiempo')).toBeVisible();
      await expect(ventana.getByRole('heading', { name: '¿Cancelar tu clase?' })).toBeVisible();
      await expect(ventana.getByText(/^(La clase regresa a tu paquete\.|Puedes reservar otra clase ese día\.)$/)).toBeVisible();
      // A tiempo, primero el que cancela y luego «Mejor me quedo».
      const botones = ventana.getByRole('button', { name: /^(Sí, cancelar|Mejor me quedo)$/ });
      await expect(botones.nth(0)).toHaveText('Sí, cancelar');
      await expect(botones.nth(1)).toHaveText('Mejor me quedo');
      await revisarAccesibilidad(page);
      // Sin internet: el aviso a 16 px arriba y abajo (H15).
      await context.setOffline(true);
      try {
        await ventana.getByRole('button', { name: 'Sí, cancelar' }).click();
        const error = ventana.getByRole('alert').filter({ hasText: SIN_INTERNET });
        await expect(error).toBeVisible();
        expect(await aireDelError(error)).toEqual({ arriba: 16, abajo: 16 });
      } finally {
        await context.setOffline(false);
      }
      await ventana.getByRole('button', { name: 'Sí, cancelar' }).click();
      // El contenedor `status` no ocupa lugar (aviso-listo.tsx): se mira el aviso, que va dentro y lo lee el lector. En
      // celular y tableta, el texto corto sin la fecha (4c, `e-av-mis-390` y grupo 5 de la quinta página, `h-av-can-*`); en
      // computadora, el de siempre.
      const listo = esComputadora(page)
        ? /^Cancelaste tu clase del .+\.\s(La clase regresó a tu paquete|Puedes reservar otra ese día)\.$/
        : /^Cancelaste tu clase\.\s(Regresó a tu paquete|Reserva otra ese día)\.$/;
      const aviso = page.locator('[data-aviso]');
      await expect(page.getByRole('status').filter({ has: aviso })).toHaveCount(1);
      await expect(aviso).toHaveText(listo, { useInnerText: true });
      await avisoArriba(page);
      // 1.13 de Fable (tanda 3): con el texto corto a 390, la tarjeta mide lo que la del dibujo (`e-av-mis-390-palomita`):
      // 195.4 (14 + 20 de la palomita + 10 + 135.4 del texto + 16). En las fotos se ve 2 px más ancha porque el dibujo la
      // centra con `translate` (orillas a medio píxel) y la app con el renglón (orillas en píxel entero).
      // Se mide lo que fija el dibujo (los 60 de relleno, palomita y hueco, más el texto medido ahí mismo) y no el número
      // suelto: el texto mide 135.4 en Windows (195) y 147 en el Chromium de Linux de CI y la Red (207), que pone cada letra
      // en píxel entero (como «Cerrar sesión» en cuenta.alumna.ts).
      // Su paquete es de 12 (no Ilimitado): en celular, siempre el corto.
      if (!esComputadora(page)) {
        await expect(aviso).toHaveText('Cancelaste tu clase.\nRegresó a tu paquete.', { useInnerText: true });
        const { ancho } = await lugarDelAviso(page);
        const texto = await aviso.evaluate((a) => Math.max(...[...a.querySelectorAll(':scope > span i')].filter((i) => i.checkVisibility()).map((i) => i.getBoundingClientRect().width)));
        expect(ancho, `14 + 20 de la palomita + 10 + ${texto} del texto + 16`).toBe(Math.round(14 + 20 + 10 + texto + 16));
        await expect(aviso).toHaveCSS('padding', '10px 16px 10px 14px');
        await expect(aviso).toHaveCSS('column-gap', '10px');
        expect((await aviso.locator('svg').first().boundingBox())!.width).toBe(20);
      }
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page).toHaveURL(/\/mis-clases$/);
      if (esComputadora(page)) await expect(page.getByRole('link', { name: /^Cancelar tu clase del? / })).toHaveCount(antes - 1);
    });

    test('tarde: «¿Segura…?», el renglón en tierra y «Mejor sí voy» primero', async ({ page }, info) => {
      suAncho(info.project.name);
      await visit(page, '/mis-clases');
      if (esComputadora(page)) {
        await page.getByRole('article').filter({ hasText: 'Faltan menos de 6 horas' }).getByRole('link', { name: /^Cancelar tu clase del? / }).click();
      } else {
        await page.getByRole('link', { name: /^Toca para cambiarla o cancelarla/ }).click();
        await page.getByRole('dialog').getByRole('link', { name: 'Cancelar la clase' }).click();
      }
      const ventana = page.getByRole('dialog');
      await expect(ventana.getByRole('heading', { name: '¿Quieres cancelarla?' })).toBeVisible();
      await expect(ventana.getByText('Estás a tiempo')).toHaveCount(0);
      await expect(ventana.getByText(/^Faltan menos de 6 horas: (sí se usa de tu paquete|cuenta como tu clase de hoy)\.$/)).toBeVisible();
      const botones = ventana.getByRole('button', { name: /^(Mejor sí voy|Sí, cancelarla)$/ });
      await expect(botones.nth(0)).toHaveText('Mejor sí voy');
      await expect(botones.nth(1)).toHaveText('Sí, cancelarla');
      await revisarAccesibilidad(page);
      await botones.nth(0).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page).toHaveURL(/\/mis-clases$/);
    });

    test('se hizo tarde mientras leía: la ventana pasa a la de tarde sin cancelar (lectura 1)', async ({ page }, info) => {
      suAncho(info.project.name);
      await visit(page, '/mis-clases');
      const tarde = await idDeLaTarde(page);
      const antes = esComputadora(page) ? await page.getByRole('link', { name: /^Cancelar tu clase del? / }).count() : 0;
      const ventana = await abrirCancelar(page);
      await expect(ventana.getByText('Estás a tiempo')).toBeVisible();
      // Lo que se le preguntó fue «a tiempo», pero va con la clase de menos de 6 horas: el servidor contesta que ya es tarde.
      const llevaba = await otraReserva(page, idDe(page.url())!, tarde);
      await ventana.getByRole('button', { name: 'Sí, cancelar' }).click();
      await expect(ventana.getByRole('heading', { name: '¿Quieres cancelarla?' })).toBeVisible();
      llevaba();
      await expect(ventana.getByText('Estás a tiempo')).toHaveCount(0);
      await expect(ventana.getByText('Mientras lo pensabas pasó la hora límite: sí se usa de tu paquete.')).toBeVisible();
      const botones = ventana.getByRole('button', { name: /^(Mejor sí voy|Sí, cancelarla)$/ });
      await expect(botones.nth(0)).toHaveText('Mejor sí voy');
      await expect(botones.nth(1)).toHaveText('Sí, cancelarla');
      await expect(page.getByRole('status').filter({ hasText: /^Cancelaste/ })).toHaveCount(0);
      await revisarAccesibilidad(page);
      await page.unrouteAll();
      await botones.nth(0).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      // No se canceló ninguna.
      if (esComputadora(page)) await expect(page.getByRole('link', { name: /^Cancelar tu clase del? / })).toHaveCount(antes);
      else await expect(page.getByRole('link', { name: /^Toca para cambiarla o cancelarla/ })).toHaveAttribute('href', new RegExp(tarde));
    });

    test('si falla: el mensaje del servidor a 16 px, y no se cierra', async ({ page }, info) => {
      suAncho(info.project.name);
      await visit(page, '/mis-clases');
      const ventana = await abrirCancelar(page);
      // Una reserva que no existe: el servidor no la cancela y dice por qué (decidido el 2026-12-05). Si no dijera
      // nada propio, saldría «No pudimos cancelar tu clase…» (`fallaDelServidor`, prueba unitaria).
      const llevaba = await otraReserva(page, idDe(page.url())!, '00000000-0000-4000-8000-000000000000');
      await ventana.getByRole('button', { name: 'Sí, cancelar' }).click();
      const error = ventana.getByRole('alert').filter({ hasText: 'No encontramos esa reserva.' });
      await expect(error).toBeVisible();
      llevaba();
      expect(await aireDelError(error)).toEqual({ arriba: 16, abajo: 16 });
      await expect(ventana.getByRole('button', { name: 'Sí, cancelar' })).toHaveAttribute('aria-describedby', 'cancelar-falla');
      await page.unrouteAll();
      await ventana.getByRole('button', { name: 'Mejor me quedo' }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    });

    test('una dirección de cancelar que ya no aplica solo enseña la pantalla', async ({ page }, info) => {
      suAncho(info.project.name);
      await visit(page, '/mis-clases?cancelar=no-existe');
      await expect(page.getByRole('heading', { level: 1, name: 'Mis clases' })).toBeAttached();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    });
  });
}

// Cambiar a otra clase (tarea 14, H10). Cada ancho tiene su alumna (`cambia-cel`, `cambia-compu`; scripts/e2e-prepare.ts):
// paquete de 12 y una clase a más de 6 horas; las pruebas van en orden y cada una lee su reserva de Mis clases (cambia al
// cambiarse). `cambiafuera` la comparten los dos anchos y solo mira. Los ids salen de tests/e2e/fixtures/datos-2d.json.

type DatosCambia = {
  cel: { ganar: string; ocupado: string; ocupadoNumero: number };
  compu: { ganar: string; ocupado: string; ocupadoNumero: number };
  casiLlena: string;
  fuera: { reserva: string; tarde: string; clase: string };
};
/** Se lee al correr (lo escribe el servidor al arrancar), no al cargar el archivo. */
const datosCambia = (): DatosCambia => JSON.parse(readFileSync('tests/e2e/fixtures/datos-2d.json', 'utf8')).cambia;

/** El paso 2: la columna «Tu nueva clase» en computadora; la hoja en celular. */
const nuevaClase = (page: Page) => (esComputadora(page) ? page.getByRole('complementary', { name: 'Tu nueva clase' }) : page.getByRole('dialog'));

/** De Mis clases a «Cambiar a otra clase» (desde «Tu clase»): el paso 1. Devuelve su dirección. */
async function abrirCambiar(page: Page) {
  await visit(page, '/mis-clases');
  const hoja = await abrirTuClase(page);
  await hoja.getByRole('link', { name: 'Cambiar a otra clase' }).click();
  await expect(page).toHaveURL(/\/mis-clases\/cambiar\/[0-9a-f-]{36}$/);
  return new URL(page.url()).pathname;
}

/** Del horario del paso 1, la primera clase que se puede tocar: el paso 2. Devuelve el id de la clase. */
async function elegirClase(page: Page) {
  await page.getByRole('main').locator('a[href^="/mis-clases/cambiar/"]').filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/mis-clases\/cambiar\/[0-9a-f-]{36}\/[0-9a-f-]{36}/);
  await expect(nuevaClase(page).getByRole('button', { name: /^Cambiar a esta clase · lugar \d+$/ })).toBeEnabled();
  return new URL(page.url()).pathname.split('/').pop()!;
}

/** Lo que manda «Cambiar a esta clase» va cambiado (`cambia(postData)`): el servidor contesta de verdad. */
async function alCambiar(page: Page, cambia: (post: string) => string) {
  await page.route('**/mis-clases/cambiar/**', async (route) => {
    const r = route.request();
    if (r.method() !== 'POST' || !r.headers()['next-action']) return route.fallback();
    await route.continue({ postData: cambia(r.postData()!) });
  });
}

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Cambiar a otra clase (${ancho})`, () => {
    test.use({ storageState: auth2d(`cambia-${ancho}`) });
    const suAncho = (nombre: string) => test.skip(nombre !== proyecto, 'Su cuenta es del otro ancho');

    test('el horario con «Elige tu nueva clase», el lugar y el aviso de «listo» en Mis clases', async ({ page }, info) => {
      suAncho(info.project.name);
      await abrirCambiar(page);
      if (esComputadora(page)) {
        const rail = page.getByRole('complementary', { name: 'Cambia tu clase' });
        await expect(rail.getByRole('heading', { name: 'Elige tu nueva clase' })).toBeVisible();
        await expect(rail.getByText('Tu clase de ahora')).toBeVisible();
        await expect(rail.getByText('Toca una clase del horario.')).toBeVisible();
        await expect(rail.getByRole('link', { name: 'No cambiar' })).toHaveAttribute('href', '/mis-clases');
      } else {
        await expect(page.getByText('Elige tu nueva clase').filter({ visible: true })).toBeVisible();
        await expect(page.getByText(/^Tu clase de ahora: \S+ \d+ · \d+:\d\d [AP]M, con .+\.$/)).toBeVisible();
        await expect(page.getByRole('main').getByRole('link', { name: 'No cambiar' })).toHaveAttribute('href', '/mis-clases');
      }
      // Tocar una clase lleva al paso 2, no a Elegir lugar del 2c; su clase de ahora no se puede tocar.
      await expect(page.getByRole('main').locator('a[href^="/clase/"]')).toHaveCount(0);
      // Aquí no reserva: cada clase dice «Elegir» (y «Elegida» la que eligió), también para el lector de pantalla
      // (decidido por el usuario el 2026-12-05).
      const clases = page.getByRole('main').locator('a[href^="/mis-clases/cambiar/"]');
      await expect(clases.first()).toHaveAccessibleName(/\. Elegir$/);
      await expect(page.getByRole('main').getByRole('link', { name: /Reservar$/ })).toHaveCount(0);
      if (esComputadora(page)) await expect(clases.filter({ visible: true }).first()).toContainText('Elegir');
      // En celular, sin la barra de abajo: sale con «No cambiar» (D1, decidido por el usuario el 2026-12-05).
      else await expect(page.getByRole('navigation', { name: 'Secciones' })).toHaveCount(0);
      await revisarAccesibilidad(page);
      await elegirClase(page);
      if (esComputadora(page)) await expect(page.getByRole('main').getByText('Elegida', { exact: true }).filter({ visible: true })).toBeVisible();
      else await expect(page.getByRole('navigation', { name: 'Secciones' })).toHaveCount(0);
      const p = nuevaClase(page);
      await expect(p.getByRole('heading', { name: /^Elige tu lugar\.?$/ })).toBeVisible();
      await expect(p.getByText(/^En lugar de tu clase del \S+ \d+ · \d+:\d\d [AP]M$/)).toBeVisible();
      // Sin el renglón chico bajo el botón (confirmado el 2026-12-04).
      await expect(p.getByText('No usa otra clase de tu paquete.')).toHaveCount(0);
      await revisarAccesibilidad(page);
      const boton = p.getByRole('button', { name: /^Cambiar a esta clase · lugar \d+$/ });
      const lugar = (await boton.textContent())!.match(/\d+$/)![0];
      await boton.click();
      await expect(page).toHaveURL(/\/mis-clases$/);
      const aviso = page.locator('[data-aviso]').filter({ hasText: new RegExp(`^Listo: tu clase ahora es .+ a las \\d+:\\d\\d [AP]M, lugar ${lugar}\\.$`) });
      await expect(aviso).toBeVisible();
      // Se enseña una sola vez.
      await page.reload();
      await expect(page.locator('[data-aviso]')).toHaveCount(0);
    });

    test('le ganan el lugar: ya está en la nueva con el sugerido y puede elegir otro (H10)', async ({ page }, info) => {
      suAncho(info.project.name);
      const d = datosCambia()[ancho];
      const paso1 = await abrirCambiar(page);
      await visit(page, `${paso1}/${d.ganar}`);
      const p = nuevaClase(page);
      await expect(p.getByRole('button', { name: /^Cambiar a esta clase · lugar \d+$/ })).toBeEnabled();
      // Pide el lugar que ya tiene otra alumna, como si se lo hubieran ganado mientras lo veía.
      await alCambiar(page, (post) => post.replace(/"reformerId":"[0-9a-f-]{36}"/, `"reformerId":"${d.ocupado}"`));
      await p.getByRole('button', { name: /^Cambiar a esta clase · lugar \d+$/ }).click();
      // 4c (f-ya): el aviso corto, en un renglón; sin «puedes elegir otro».
      const avisoGanado = p.getByRole('alert').filter({ hasText: new RegExp(`^Alguien tomó el lugar ${d.ocupadoNumero}\\. Te pasamos al \\d+\\.$`) });
      await expect(avisoGanado).toBeVisible();
      await expect(p.getByText(/puedes elegir otro/)).toHaveCount(0);
      await expect(p.getByRole('heading', { name: /^Ya cambiaste tu clase\.?$/ })).toBeVisible();
      await expect(p.getByRole('button', { name: `Reformer ${d.ocupadoNumero}, se acaba de ocupar` })).toBeVisible();
      const quedo = p.getByRole('button', { name: /^Me quedo con el \d+$/ });
      await expect(quedo).toBeVisible();
      const nuevo = (await quedo.textContent())!.match(/\d+$/)![0];
      await expect(avisoGanado).toHaveText(`Alguien tomó el lugar ${d.ocupadoNumero}. Te pasamos al ${nuevo}.`);
      // Sin ✕ («Me quedo con el N» es la salida) y sin el rótulo «Elegiste el reformer N» (lo dice el botón).
      await expect(p.getByRole('button', { name: 'Cerrar' })).toHaveCount(0);
      await expect(p.getByText(/^Elegiste el /)).toHaveCount(0);
      // B6 (3e): sin el renglón de apoyo «Tu clase ya es…» (el error va solo), y el aviso al centro, sin sus dos líneas.
      await expect(p.getByText(/^Tu clase ya es /)).toHaveCount(0);
      expect(await avisoGanado.evaluate((el) => { const s = getComputedStyle(el); return [s.textAlign, s.justifyContent, s.borderTopWidth, s.borderBottomWidth, s.paddingTop]; })).toEqual(['center', 'center', '0px', '0px', '0px']);
      // En un renglón (14/21).
      expect(await avisoGanado.evaluate((el) => Math.round(el.getBoundingClientRect().height))).toBe(21);
      // La acción vuelve a pedir la página: sigue aquí, no la manda a Mis clases a media pantalla.
      await page.waitForLoadState('networkidle');
      await expect(page).toHaveURL(new RegExp(`${d.ganar}$`));
      await expect(quedo).toBeVisible();
      await revisarAccesibilidad(page);
      await page.unrouteAll();
      // Otro lugar de la misma clase, sobre la reserva nueva. El suyo sigue diciendo «Tuyo» (no «El de ahora») y «Me quedo
      // con el N» baja a botón callado, que regresa al principio.
      await p.getByRole('button', { name: /, libre$/ }).first().click();
      await expect(p.getByRole('button', { name: `Reformer ${nuevo}, el que tienes` })).toContainText('Tuyo');
      await expect(p.getByText('El de ahora')).toHaveCount(0);
      await expect(p.getByText(/^Elegiste el /)).toHaveCount(0);
      const callado = p.getByRole('button', { name: `Me quedo con el ${nuevo}` });
      await expect(callado).toBeVisible();
      await expect(callado).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      await callado.click();
      await expect(p.getByRole('button', { name: /^Cambiar al lugar \d+$/ })).toHaveCount(0);
      await expect(p.getByRole('button', { name: `Reformer ${nuevo}, el tuyo` })).toHaveAttribute('aria-pressed', 'true');
      await p.getByRole('button', { name: /, libre$/ }).first().click();
      const otro = p.getByRole('button', { name: /^Cambiar al lugar \d+$/ });
      const lugar = (await otro.textContent())!.match(/\d+$/)![0];
      await otro.click();
      await expect(page).toHaveURL(/\/mis-clases$/);
      await expect(page.locator('[data-aviso]').filter({ hasText: new RegExp(`, lugar ${lugar}\\.$`) })).toBeVisible();
    });

    test('se llena antes: sigue en su clase, «Elegir otra clase» y «No cambiar» (en la hoja, la ✕)', async ({ page, browser }, info) => {
      suAncho(info.project.name);
      const { casiLlena } = datosCambia();
      const paso1 = await abrirCambiar(page);
      await visit(page, `${paso1}/${casiLlena}`);
      const p = nuevaClase(page);
      await expect(p.getByRole('button', { name: /^Cambiar a esta clase · lugar \d+$/ })).toBeEnabled();
      // Otra alumna, en otra ventana, toma el último lugar mientras ella lo piensa.
      const otra = await browser.newPage({ storageState: auth2d(`ocupa-${ancho}`), viewport: info.project.use.viewport, baseURL: info.project.use.baseURL });
      // Lo que ya tenía antes de reservar: al final se cancela solo la reserva nueva, si la hubo.
      let antes: Set<string> | null = null;
      try {
        antes = await reservasDe(otra);
        await otra.goto(`/clase/${casiLlena}`);
        const q = esComputadora(otra) ? otra.getByRole('complementary', { name: 'Tu reserva' }) : otra.getByRole('dialog');
        await q.getByRole('button', { name: /^Reservar el lugar \d+$/ }).click();
        await expect(otra).toHaveURL(/\/hecha$/);

        await p.getByRole('button', { name: /^Cambiar a esta clase · lugar \d+$/ }).click();
        // 4c (f-llena, elegido por el usuario): el título dice qué pasó y, en gris, lo que conserva. En la hoja, con ✕ y sin «No
        // cambiar» (D-69; crítica 1, 2026-12-15); la columna de computadora conserva su «No cambiar», sin ✕.
        await expect(p.getByRole('heading', { name: /^Se llenó la clase\.?$/ })).toBeVisible();
        await expect(p.getByText(/Alguien tomó el último lugar/)).toHaveCount(0);
        const conserva = p.getByRole('status').filter({ hasText: /^Sigues en tu clase del \S+ \d+\.$/ });
        await expect(conserva).toBeVisible();
        await expect(p.getByRole('button', { name: 'Cerrar' })).toHaveCount(esComputadora(page) ? 0 : 1);
        // Al centro, sin líneas ni relleno, en gris y en un renglón.
        expect(await conserva.evaluate((el) => { const s = getComputedStyle(el); return [s.textAlign, s.borderTopWidth, s.paddingTop, s.color, Math.round(el.getBoundingClientRect().height)]; })).toEqual(['center', '0px', '0px', 'rgba(44, 44, 44, 0.75)', 21]);
        await expect(p.getByRole('group', { name: 'Elige tu reformer' }).getByRole('button', { name: /, libre$/ })).toHaveCount(0);
        const elegir = p.getByRole('link', { name: 'Elegir otra clase' });
        await expect(elegir).toHaveAttribute('href', paso1);
        // El botón que tenía el foco desapareció: el foco pasa a «Elegir otra clase».
        await expect(elegir).toBeFocused();
        await expect(p.getByRole('button', { name: /^Cambiar a esta clase/ })).toHaveCount(0);
        if (esComputadora(page)) {
          await p.getByRole('link', { name: 'No cambiar' }).click();
          await expect(page).toHaveURL(/\/mis-clases$/);
        } else {
          await expect(p.getByRole('link', { name: 'No cambiar' })).toHaveCount(0);
          // La ✕ cierra la hoja como siempre: regresa al horario de la nueva clase (`paso1`).
          await p.getByRole('button', { name: 'Cerrar' }).click();
          await expect(page).toHaveURL((u) => u.pathname === paso1);
        }
        // No se cambió: no hay aviso de «listo».
        await expect(page.locator('[data-aviso]')).toHaveCount(0);
      } finally {
        // La otra suelta el lugar que tomó (solo esa reserva): una clase llena sale apagada y no pasa la revisión de
        // contraste de las pruebas del 2c, que miran todos los días. La ventana se cierra pase lo que pase.
        try {
          if (antes) {
            const ya = antes;
            for (const id of [...(await reservasDe(otra))].filter((x) => !ya.has(x))) {
              await otra.goto(`/mis-clases?cancelar=${id}`);
              await otra.getByRole('dialog').getByRole('button', { name: 'Sí, cancelar' }).click();
              await expect(otra.getByRole('dialog')).toHaveCount(0);
            }
          }
        } finally {
          await otra.close();
        }
      }
    });

    test('si falla: «No pudimos cambiar tu clase…» a 16 px; sin internet, su aviso', async ({ page, context }, info) => {
      suAncho(info.project.name);
      const paso1 = await abrirCambiar(page);
      const reserva = paso1.split('/').pop()!;
      await elegirClase(page);
      const p = nuevaClase(page);
      // Con una reserva que no existe: el servidor no cambia nada.
      await alCambiar(page, (post) => post.replaceAll(reserva, '00000000-0000-4000-8000-000000000000'));
      const boton = p.getByRole('button', { name: /^Cambiar a esta clase · lugar \d+$/ });
      await boton.click();
      const error = p.getByRole('alert').filter({ hasText: /^No pudimos cambiar tu clase\. Sigues en la del \S+ \d+\. Inténtalo de nuevo\.$/ });
      await expect(error).toBeVisible();
      expect((await aireDelError(error)).arriba).toBe(16);
      await expect(boton).toHaveAttribute('aria-describedby', (await error.getAttribute('id'))!);
      await page.unrouteAll();
      await context.setOffline(true);
      try {
        await boton.click();
        await expect(p.getByRole('alert').filter({ hasText: SIN_INTERNET })).toBeVisible();
      } finally {
        await context.setOffline(false);
      }
    });
  });
}

test.describe('Cambiar a otra clase: fuera de su paquete y ya tarde', () => {
  test.use({ storageState: auth2d('cambiafuera') });

  test('una clase después de su vencimiento: el botón apagado, el porqué y «Ver paquetes»', async ({ page }) => {
    const { fuera } = datosCambia();
    await visit(page, `/mis-clases/cambiar/${fuera.reserva}/${fuera.clase}`);
    const p = nuevaClase(page);
    await expect(p.getByText('Esa clase queda fuera de tu paquete: vence antes de ese día.')).toBeVisible();
    await expect(p.getByRole('button', { name: 'Cambiar a esta clase' })).toBeDisabled();
    await expect(p.getByRole('link', { name: 'Ver paquetes' })).toHaveAttribute('href', '/paquetes');
    // B6 (3e): la frase al centro y «Ver paquetes» debajo, al centro.
    const frase = p.getByText('Esa clase queda fuera de tu paquete: vence antes de ese día.');
    const ver = p.getByRole('link', { name: 'Ver paquetes' });
    // Las dos cajas se miden en el mismo cuadro: en celular la hoja todavía sube al llegar, y medidas por separado
    // cada una sale de otro momento de la subida.
    const boton = p.getByRole('button', { name: 'Cambiar a esta clase' });
    const [f, v, b] = await frase.evaluate((fr, [li, bo]) => {
      const caja = (el: Element) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
      return [caja(fr), caja(li as Element), caja(bo as Element)];
    }, [await ver.elementHandle(), await boton.elementHandle()] as const);
    // `.pie .btn+.ap-r{margin-top:12px}` del dibujo, más los 8 entre piezas del pie: 20 del botón a la frase.
    expect(f.y - (b.y + b.height), 'la frase a 20 del botón').toBeCloseTo(20, 0);
    expect(v.y, '«Ver paquetes» debajo de la frase').toBeGreaterThanOrEqual(f.y + f.height - 0.5);
    expect(Math.abs(v.x + v.width / 2 - (f.x + f.width / 2)), 'los dos al centro').toBeLessThan(1.5);
    expect(await frase.evaluate((el) => getComputedStyle(el).textAlign)).toBe('center');
    await revisarAccesibilidad(page);
  });

  test('a menos de 6 horas ya no se puede cambiar; una dirección que no es suya regresa a Mis clases', async ({ page }) => {
    const { fuera } = datosCambia();
    await visit(page, `/mis-clases/cambiar/${fuera.tarde}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Ya no se puede cambiar' })).toBeVisible();
    await expect(page.getByText('Faltan menos de 6 horas para tu clase, así que ya no se puede cambiar.')).toBeVisible();
    await revisarAccesibilidad(page);
    await visit(page, `/mis-clases/cambiar/${fuera.tarde}/${fuera.clase}`);
    await expect(page).toHaveURL(new RegExp(`/mis-clases/cambiar/${fuera.tarde}$`));
    await visit(page, '/mis-clases/cambiar/no-existe');
    await expect(page).toHaveURL(/\/mis-clases$/);
    // «No cambiar» del paso 1 regresa a Mis clases sin cambiar nada.
    await visit(page, `/mis-clases/cambiar/${fuera.reserva}`);
    await page.getByRole('link', { name: 'No cambiar' }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/mis-clases$/);
  });
});

// Ya marcada como que llegó (decisión del usuario del 2026-12-08). `llego` (los dos anchos, solo mira; scripts/e2e-prepare.ts):
// una clase en unas 3 horas con la marca de la lista. Sin «Cancelar» ni «Cambiar a otra clase»; las direcciones de cancelar y
// de cambiar tampoco dejan.
const datosLlego = (): { reserva: string } => JSON.parse(readFileSync('tests/e2e/fixtures/datos-2d.json', 'utf8')).llego;

test.describe('Ya marcada como que llegó', () => {
  test.use({ storageState: auth2d('llego') });

  test('sin «Cancelar» ni «Cambiar a otra clase», con su porqué; las direcciones no dejan', async ({ page }) => {
    const { reserva } = datosLlego();
    await visit(page, '/mis-clases');
    await expect(page.getByRole('heading', { level: 1, name: 'Mis clases' })).toBeAttached();
    await expect(page.getByRole('link', { name: /^Cancelar tu clase del? / })).toHaveCount(0);
    // En celular, la liga de «Tu próxima clase» ya no ofrece cancelar ni cambiar de clase.
    if (!esComputadora(page)) await expect(page.getByRole('link', { name: 'Toca para cambiar de lugar' })).toBeVisible();
    // «Tu clase»: se cambia de lugar, pero no se cancela ni se cambia de clase, y la nota dice por qué (no las horas).
    const hoja = await abrirTuClase(page);
    await expect(hoja.getByText('Ya te marcaron como que llegaste: esta clase ya no se puede cancelar ni cambiar a otra, pero sí de lugar.')).toBeVisible();
    await expect(hoja.getByRole('link', { name: 'Cancelar la clase' })).toHaveCount(0);
    await expect(hoja.getByRole('link', { name: 'Cambiar a otra clase' })).toHaveCount(0);
    await revisarAccesibilidad(page);
    // `?cancelar=` de su reserva solo enseña la pantalla.
    await visit(page, `/mis-clases?cancelar=${reserva}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Mis clases' })).toBeAttached();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // «Cambiar a otra clase» por la dirección: «Ya no se puede cambiar», con el porqué de la marca.
    await visit(page, `/mis-clases/cambiar/${reserva}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Ya no se puede cambiar' })).toBeVisible();
    await expect(page.getByText('Ya te marcaron como que llegaste: esta clase ya no se puede cambiar.')).toBeVisible();
  });
});

// Cambiar a otra clase que sale del paquete en fila (tarea 17). `cambiasigue-<ancho>`: un paquete de 8 que vence en 2 días
// con una clase y uno de 12 en fila; la clase nueva es de cuando ya corre el de la fila.
for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Cambiar a otra clase del siguiente paquete (${ancho})`, () => {
    // En un reintento ya se cambió: no hay de dónde cambiar.
    test.describe.configure({ retries: 0 });
    test.use({ storageState: auth2d(`cambiasigue-${ancho}`) });

    test('el aviso de «listo» dice «Se toma de tu siguiente paquete.»', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      const d = datos17().sigue[ancho];
      await visit(page, `/mis-clases/cambiar/${d.reserva}/${d.clase}`);
      const boton = nuevaClase(page).getByRole('button', { name: /^Cambiar a esta clase · lugar \d+$/ });
      await expect(boton).toBeEnabled();
      await boton.click();
      await expect(page).toHaveURL(/\/mis-clases$/);
      await expect(page.locator('[data-aviso]').filter({ hasText: /^Listo: tu clase ahora es .+ a las \d+:\d\d [AP]M, lugar \d+\. Se toma de tu siguiente paquete\.$/ })).toBeVisible();
    });
  });
}

// Mis clases de punta a punta (tarea 17). Va al final del archivo (`workers: 1`): de las tres clases de `misclases-<ancho>`,
// la 13 ya canceló una a tiempo; le quedan la que empieza en unas 3 horas (su próxima) y una a tiempo.

/** Abre «Tu clase» de su próxima: en computadora, «Cambiar tu clase de …» del primer boleto; en celular, la próxima en grande. */
async function abrirLaProxima(page: Page) {
  await page
    .getByRole('link', { name: /^Cambiar tu clase del? |^Toca para cambiar/ })
    .filter({ visible: true })
    .first()
    .click();
  await expect(page.getByRole('dialog').getByText('Tu clase.')).toBeVisible();
  return page.getByRole('dialog');
}

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Mis clases de punta a punta (${ancho})`, () => {
    // Cuenta con lo que dejaron las de arriba y cancela: un reintento no tendría qué cancelar.
    test.describe.configure({ retries: 0 });
    test.use({ storageState: auth2d(`misclases-${ancho}`) });

    test('la que empieza pronto: cambiar de lugar, no de clase; cancelar tarde y la otra a tiempo', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      await visit(page, '/mis-clases');
      await expect(page.getByText('Faltan menos de 6 horas').filter({ visible: true }).first()).toBeVisible();
      // El saldo: en computadora, las fichas de «Tu paquete»; en celular, su número grande.
      const quedan = async () =>
        esComputadora(page)
          ? Number((await paquete(page).getByRole('img', { name: /^\d+ de 12 clases$/ }).getAttribute('aria-label'))!.match(/^\d+/)![0])
          : Number((await paquete(page).innerText()).match(/(\d+)\s*clases? te queda/)![1]);
      const antes = await quedan();

      // «Tu clase» de la que empieza pronto: se puede cambiar de lugar, no de clase (lectura 4, H8).
      let tuClase = await abrirLaProxima(page);
      await expect(tuClase.getByText('Faltan menos de 6 horas. Ya no se puede cambiar a otra clase, pero sí de lugar.')).toBeVisible();
      await expect(tuClase.getByRole('link', { name: 'Cambiar a otra clase' })).toHaveCount(0);
      const libre = tuClase.getByRole('group', { name: 'Elige tu reformer' }).getByRole('button', { name: /, libre$/ }).first();
      const numero = (await libre.getAttribute('aria-label'))!.match(/Reformer (\d+)/)![1];
      await libre.click();
      await tuClase.getByRole('button', { name: `Cambiar al lugar ${numero}` }).click();
      await expect(page.locator('[data-aviso]').filter({ hasText: `Listo: ahora tienes el lugar ${numero}.` })).toBeVisible();

      // Cancelar tarde: la ventana lo dice, «Mejor sí voy» va primero y la clase no regresa.
      if (esComputadora(page)) {
        await page.getByRole('article').filter({ hasText: 'Faltan menos de 6 horas' }).getByRole('link', { name: /^Cancelar tu clase del? / }).click();
      } else {
        tuClase = await abrirLaProxima(page);
        await tuClase.getByRole('link', { name: 'Cancelar la clase' }).click();
      }
      const tarde = page.getByRole('dialog');
      await expect(tarde.getByRole('heading', { name: '¿Quieres cancelarla?' })).toBeVisible();
      await expect(tarde.getByText('Faltan menos de 6 horas: sí se usa de tu paquete.')).toBeVisible();
      await expect(tarde.getByRole('button', { name: /^(Mejor sí voy|Sí, cancelarla)$/ }).first()).toHaveText('Mejor sí voy');
      await tarde.getByRole('button', { name: 'Sí, cancelarla' }).click();
      // Corto (4c, grupo 5 de la quinta página, `h-av-can-*-tarde`); en computadora, el mismo en un renglón, a 10 del título y a
      // 9 de «Reservar otra clase» (sexta página, grupo 10, `i-tar-*`).
      const avisoTarde = page.locator('[data-aviso]');
      await expect(avisoTarde).toHaveText(esComputadora(page) ? 'Cancelaste tarde. Sí se usó tu clase.' : /^Cancelaste tarde\.\sSí se usó tu clase\.$/, { useInnerText: true });
      if (esComputadora(page)) {
        await expect.poll(() => avisoTarde.evaluate((a) => a.getAnimations().every((x) => x.playState === 'finished'))).toBe(true);
        const a = (await avisoTarde.boundingBox())!;
        expect(Math.round(a.height), 'un renglón').toBe(40);
        const titulo = (await page.getByRole('heading', { level: 1, name: 'Mis clases' }).boundingBox())!;
        const reservar = (await page.getByRole('link', { name: 'Reservar otra clase' }).filter({ visible: true }).boundingBox())!;
        const medidas = JSON.stringify({ aviso: a, titulo: titulo.y, reservar: reservar.y });
        expect(Math.round(titulo.y - (a.y + a.height)), `a 10 del título ${medidas}`).toBe(10);
        expect(Math.round(reservar.y - (a.y + a.height)), `a 9 de «Reservar otra clase» ${medidas}`).toBe(9);
      }
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect.poll(quedan).toBe(antes);
      await expect(page.getByText('Faltan menos de 6 horas').filter({ visible: true })).toHaveCount(0);

      // Cancelar a tiempo la que queda: la clase regresa (el saldo sube) y ya no tiene clases.
      if (esComputadora(page)) await page.getByRole('link', { name: /^Cancelar tu clase del? / }).click();
      else await (await abrirLaProxima(page)).getByRole('link', { name: 'Cancelar la clase' }).click();
      const aTiempo = page.getByRole('dialog');
      await expect(aTiempo.getByRole('heading', { name: '¿Cancelar tu clase?' })).toBeVisible();
      await expect(aTiempo.getByText('Estás a tiempo')).toBeVisible();
      await expect(aTiempo.getByText('La clase regresa a tu paquete.')).toBeVisible();
      await aTiempo.getByRole('button', { name: 'Sí, cancelar' }).click();
      await expect(page.locator('[data-aviso]').filter({ hasText: /La clase regresó a tu paquete\.$/ })).toBeVisible();
      await expect.poll(quedan).toBe(antes + 1);
      await expect(page.getByText('Aún no tienes clases reservadas.').filter({ visible: true }).first()).toBeVisible();
      await revisarAccesibilidad(page);
    });
  });
}

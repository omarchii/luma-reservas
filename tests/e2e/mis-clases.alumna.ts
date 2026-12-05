import { expect, test, type Page } from '@playwright/test';
import { ANCHOS, aireDelError, auth2d, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

// Mis clases (2d, tarea 12). Cada ancho tiene su alumna (`misclases-cel`, `misclases-compu`; scripts/e2e-prepare.ts):
// paquete de 12, dos clases a más de 6 horas el mismo día y una que empieza en unas 3 horas (su próxima). El archivo se
// corre entero y en orden (`workers: 1`): la 13 y la 17 suman sus pruebas al final y cuentan con lo que dejaron estas.

const SIN_INTERNET = 'Parece que no hay internet. Revisa tu conexión y vuelve a intentar.';
const paquete = (page: Page) => (esComputadora(page) ? page.getByRole('complementary', { name: 'Tu paquete' }) : page.getByRole('region', { name: 'Tu paquete' }));

/** Abre «Tu clase» de la última clase a tiempo (la alumna tiene dos a más de 6 horas). */
async function abrirTuClase(page: Page) {
  if (esComputadora(page)) await page.getByRole('link', { name: /^Cambiar tu clase de / }).last().click();
  else await page.getByRole('main').getByRole('link', { name: /^(Toca para cambiarla o cancelarla|.+ · \d+:\d\d [AP]M)/ }).last().click();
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
      if (!esComputadora(page)) await expect(page.getByText('Tu próxima clase')).toBeVisible();
      await expect(paquete(page).getByText(/^(clases? te queda|una clase por día)/).first()).toBeVisible();
      await expect(page.getByText('Faltan menos de 6 horas').filter({ visible: true }).first()).toBeVisible();
      await expect(page.getByRole('img', { name: /clases? de 100$/ }).filter({ visible: true })).toBeVisible();
      await expect(page.getByRole('link', { name: /Ver mi camino/ }).filter({ visible: true })).toHaveAttribute('href', '/mis-clases/camino');
      await revisarAccesibilidad(page);
    });

    test('cambiar de lugar: el botón sale al elegir otro, y el aviso de «listo» abajo', async ({ page }, info) => {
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
      const aviso = page.locator('[data-aviso="abajo"]').filter({ hasText: listo });
      await expect(aviso).toBeVisible();
      await expect(page).toHaveURL(/\/mis-clases$/);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await aviso.getByRole('button', { name: 'Cerrar el aviso' }).click();
      await expect(aviso).toHaveCount(0);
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
  if (esComputadora(page)) await page.getByRole('link', { name: /^Cancelar tu clase de / }).last().click();
  else await (await abrirTuClase(page)).getByRole('link', { name: 'Cancelar la clase' }).click();
  await expect(page).toHaveURL(/\/mis-clases\?cancelar=/);
  const ventana = page.getByRole('dialog');
  await expect(ventana.getByRole('heading', { name: /^¿(Cancelar tu clase|Segura que quieres cancelarla)\?$/ })).toBeVisible();
  return ventana;
}

/** El id de la reserva que la pantalla abre: `?cancelar=` o `?clase=`. */
const idDe = (url: string) => new URL(url, 'http://x').searchParams.get('cancelar') ?? new URL(url, 'http://x').searchParams.get('clase');

/** La reserva de su próxima clase, la de menos de 6 horas. */
async function idDeLaTarde(page: Page) {
  const liga = esComputadora(page) ? page.getByRole('link', { name: /^Cancelar tu clase de / }).first() : page.getByRole('link', { name: /^Toca para cambiarla o cancelarla/ });
  return idDe((await liga.getAttribute('href'))!)!;
}

/**
 * Lo que manda «Sí, cancelar» va con otra reserva: `cambia(postData)`. Así se prueba lo que contesta el servidor de
 * verdad sin mover su reloj (el «ya es tarde» de la lectura 1) ni cancelar la clase de la ventana.
 */
async function otraReserva(page: Page, de: string, a: string) {
  await page.route('**/mis-clases*', async (route) => {
    const r = route.request();
    if (r.method() !== 'POST' || !r.headers()['next-action']) return route.fallback();
    await route.continue({ postData: r.postData()!.replaceAll(de, a) });
  });
}

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Cancelar (${ancho})`, () => {
    test.use({ storageState: auth2d(`misclases-${ancho}`) });
    const suAncho = (nombre: string) => test.skip(nombre !== proyecto, 'Su cuenta es del otro ancho');

    test('a tiempo: «Estás a tiempo», un renglón y el aviso arriba al cancelar', async ({ page, context }, info) => {
      suAncho(info.project.name);
      await visit(page, '/mis-clases');
      const antes = esComputadora(page) ? await page.getByRole('link', { name: /^Cancelar tu clase de / }).count() : 0;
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
      // El contenedor `status` no ocupa lugar (aviso-listo.tsx): se mira el aviso, que va dentro y lo lee el lector.
      const listo = /^Cancelaste tu clase del .+\. (La clase regresó a tu paquete|Puedes reservar otra ese día)\.$/;
      await expect(page.getByRole('status').filter({ hasText: listo })).toHaveCount(1);
      // H17: el de «ya canceló» sale arriba.
      const aviso = page.locator('[data-aviso="arriba"]').filter({ hasText: listo });
      await expect(aviso).toBeVisible();
      expect((await aviso.boundingBox())!.y).toBeLessThan(200);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page).toHaveURL(/\/mis-clases$/);
      if (esComputadora(page)) await expect(page.getByRole('link', { name: /^Cancelar tu clase de / })).toHaveCount(antes - 1);
    });

    test('tarde: «¿Segura…?», el renglón en tierra y «Mejor sí voy» primero', async ({ page }, info) => {
      suAncho(info.project.name);
      await visit(page, '/mis-clases');
      if (esComputadora(page)) {
        await page.getByRole('article').filter({ hasText: 'Faltan menos de 6 horas' }).getByRole('link', { name: /^Cancelar tu clase de / }).click();
      } else {
        await page.getByRole('link', { name: /^Toca para cambiarla o cancelarla/ }).click();
        await page.getByRole('dialog').getByRole('link', { name: 'Cancelar la clase' }).click();
      }
      const ventana = page.getByRole('dialog');
      await expect(ventana.getByRole('heading', { name: '¿Segura que quieres cancelarla?' })).toBeVisible();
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
      const antes = esComputadora(page) ? await page.getByRole('link', { name: /^Cancelar tu clase de / }).count() : 0;
      const ventana = await abrirCancelar(page);
      await expect(ventana.getByText('Estás a tiempo')).toBeVisible();
      // Lo que se le preguntó fue «a tiempo», pero va con la clase de menos de 6 horas: el servidor contesta que ya es tarde.
      await otraReserva(page, idDe(page.url())!, tarde);
      await ventana.getByRole('button', { name: 'Sí, cancelar' }).click();
      await expect(ventana.getByRole('heading', { name: '¿Segura que quieres cancelarla?' })).toBeVisible();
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
      if (esComputadora(page)) await expect(page.getByRole('link', { name: /^Cancelar tu clase de / })).toHaveCount(antes);
      else await expect(page.getByRole('link', { name: /^Toca para cambiarla o cancelarla/ })).toHaveAttribute('href', new RegExp(tarde));
    });

    test('si falla: «No pudimos cancelar tu clase…» a 16 px, y no se cierra', async ({ page }, info) => {
      suAncho(info.project.name);
      await visit(page, '/mis-clases');
      const ventana = await abrirCancelar(page);
      // Una reserva que no existe: el servidor no la cancela.
      await otraReserva(page, idDe(page.url())!, '00000000-0000-4000-8000-000000000000');
      await ventana.getByRole('button', { name: 'Sí, cancelar' }).click();
      const error = ventana.getByRole('alert').filter({ hasText: 'No pudimos cancelar tu clase. Inténtalo de nuevo.' });
      await expect(error).toBeVisible();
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

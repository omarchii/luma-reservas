import { expect, test } from '@playwright/test';
import { anchosDe, recorrerPiezas } from './capturas-piezas-comun';
import { DUENA, visit } from './helpers';

// Reservar por una alumna (A8 del plan de Hoy y Clases), para ponerla junto al dibujo. La alumna de la muestra no existe en
// la base y «Reservar en el lugar …» solo se toca con la red cortada: nada cambia la semilla.
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
// El servidor de desarrollo compila la pantalla la primera vez que se abre.
test.setTimeout(300_000);
test.use({ storageState: DUENA });

const RUTA = '/panel/muestrario/reservar';

test('reservar por una alumna: buscarla, el día y la clase, el lugar, sin red, llena y sin clases', async ({ page }, info) => {
  test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
  const hoja = page.getByRole('dialog', { name: 'Reservar por una alumna' });
  const masGrande = () => page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
  const libre = hoja.getByRole('radio', { name: /, libre$/ });
  const elegido = hoja.getByRole('radio', { name: /, para Ivonne$/ });
  const reservar = hoja.getByRole('button', { name: /^Reservar en el lugar \d+$/ });

  const buscar = async () => {
    await visit(page, `${RUTA}?abierta=reservar`);
    await expect(hoja.getByRole('searchbox', { name: '¿Para quién?' })).toBeFocused();
  };
  /** Elige el primer lugar libre (el radio cubre todo su lugar). */
  const lugar = async () => {
    await visit(page, `${RUTA}?abierta=lugar`);
    await expect(hoja.getByRole('button', { name: 'Elige un lugar' })).toBeDisabled();
    await libre.first().click();
    await expect(elegido).toBeChecked();
    await expect(reservar).toBeEnabled();
  };
  /** Desde la clase, eligiendo a una alumna de verdad: su renglón lleva «Cambiar» (no se reserva). */
  const conCambiar = async () => {
    await buscar();
    await hoja.getByRole('searchbox', { name: '¿Para quién?' }).fill('mart');
    await hoja.getByRole('button', { name: /Sofía Martínez/ }).first().click();
    await expect(hoja.getByRole('button', { name: 'Cambiar de alumna' })).toBeVisible();
  };
  const suya = async () => {
    await visit(page, `${RUTA}?abierta=suya`);
    const clase = page.getByRole('dialog', { name: '¿A qué clase?' }).getByRole('button', { name: /Ya tiene lugar/ }).first();
    await expect(clase).toBeDisabled();
    await clase.scrollIntoViewIfNeeded();
  };
  const llena = async () => {
    await visit(page, `${RUTA}?abierta=llena`);
    await expect(hoja.getByRole('heading', { name: 'Esta clase ya está llena' })).toBeVisible();
  };
  const clases = async (caso: 'dias' | 'flechas') => {
    await visit(page, `${RUTA}?abierta=${caso}`);
    await expect(page.getByRole('dialog', { name: '¿A qué clase?' }).getByRole('button', { name: /Clase de la/ }).first()).toBeVisible();
  };
  const estados = async () => {
    await visit(page, RUTA);
    await expect(page.getByRole('heading', { name: 'A Regina no le quedan clases' }).first()).toBeVisible();
  };
  const con = (abrir: () => Promise<void>) => async () => {
    await abrir();
    await masGrande();
  };

  await recorrerPiezas(page, info, [
    ['reservar', buscar],
    ['reservar-lugar', lugar],
    ['reservar-cambiar', conCambiar],
    ['reservar-suya', suya],
    [
      // Sin red: el error va solo, lo elegido se queda y no se va a la pantalla de error.
      'reservar-sin-red',
      async () => {
        await lugar();
        await page.route(`**${RUTA}**`, (r) => (r.request().method() === 'POST' ? r.abort('internetdisconnected') : r.continue()));
        try {
          await reservar.click();
          await expect(hoja.getByRole('alert')).toHaveText('No se pudo reservar. Revisa tu internet y vuelve a intentar.');
        } finally {
          await page.unroute(`**${RUTA}**`);
        }
        await expect(hoja.getByText(/^Le avisamos a Ivonne/)).toHaveCount(0);
        await expect(elegido).toBeChecked();
        await expect(reservar).toBeEnabled();
      },
    ],
    [
      // Se cierra con la reserva en vuelo: lo que pasó se dice en un aviso, y al volver a abrir empieza en blanco.
      'reservar-otra-vez',
      async () => {
        await lugar();
        let soltar = () => {};
        const cerrada = new Promise<void>((listo) => (soltar = listo));
        await page.route(`**${RUTA}**`, async (r) => {
          if (r.request().method() !== 'POST') return r.continue();
          await cerrada;
          return r.abort('internetdisconnected');
        });
        try {
          await reservar.click();
          await expect(hoja.getByRole('button', { name: 'Reservando…' })).toBeVisible();
          await page.keyboard.press('Escape');
          await expect(hoja).toBeHidden();
          await page.getByRole('button', { name: 'Reservar: el lugar' }).click();
          await expect(hoja.getByRole('button', { name: 'Elige un lugar' })).toBeVisible();
          soltar();
          await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'No se pudo reservar a Ivonne. Revisa tu internet y vuelve a intentar.' })).toBeVisible();
        } finally {
          soltar();
          await page.unroute(`**${RUTA}**`);
        }
        // La de antes no cierra ni toca la que se volvió a abrir.
        await expect(hoja).toBeVisible();
        await expect(hoja.getByRole('alert')).toHaveCount(0);
        await expect(elegido).toHaveCount(0);
      },
    ],
    ['reservar-llena', llena],
    ['reservar-dias', () => clases('dias')],
    [
      // Eligió la clase aquí: «Regresar» vuelve a la lista del mismo día. La foto, en el lugar, con sus dos botones.
      'reservar-regresar',
      async () => {
        await clases('dias');
        const lista = page.getByRole('dialog', { name: '¿A qué clase?' });
        const dia = lista.getByRole('radio', { checked: true });
        const era = await dia.textContent();
        const conLugar = lista.getByRole('button', { name: /Quedan? \d+ lugar/ }).first();
        await conLugar.click();
        // El foco va al paso nuevo, que se llama por lo que pregunta.
        await expect(hoja.getByRole('group', { name: '¿En qué lugar?' })).toBeFocused();
        await hoja.getByRole('button', { name: 'Regresar' }).click();
        await expect(dia).toHaveText(era!);
        await conLugar.click();
        await expect(hoja.getByRole('button', { name: 'Regresar' })).toBeVisible();
      },
    ],
    ['reservar-flechas', () => clases('flechas')],
    ['reservar-estados', estados],
    ['reservar-lugar-mas-grande', con(lugar)],
    ['reservar-cambiar-mas-grande', con(conCambiar)],
    ['reservar-suya-mas-grande', con(suya)],
    ['reservar-llena-mas-grande', con(llena)],
    ['reservar-dias-mas-grande', con(() => clases('dias'))],
    ['reservar-flechas-mas-grande', con(() => clases('flechas'))],
    ['reservar-estados-mas-grande', con(estados)],
  ]);
});

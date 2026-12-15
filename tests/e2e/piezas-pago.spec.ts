import { expect, test, type Locator, type Page } from '@playwright/test';
import { DUENA, revisarAccesibilidad, visit } from './helpers';

// Las piezas del dinero de Alumnas (tarea 3 del plan), en el muestrario y tocándolas de verdad: elegir el paquete y «¿Cómo
// paga?». No guardan nada. En el teléfono se toca con el dedo; en la computadora, con el ratón.
test.use({ storageState: DUENA });
test.setTimeout(120_000);

const abrir = (page: Page, estado: string) => visit(page, `/panel/muestrario/como-paga?estado=${estado}`);
const forma = (page: Page, nombre: string) => page.getByRole('group', { name: 'Cómo paga' }).getByRole('button', { name: new RegExp(`^${nombre}`) });
const monto = (page: Page, como: string) => page.getByRole('textbox', { name: `Cuánto paga ${como}` });
const montos = (page: Page) => page.getByRole('textbox', { name: /^Cuánto paga/ });
/** El renglón que dice cómo va la cuenta. */
const cuenta = (page: Page) => page.getByRole('main').getByRole('status');
const tocar = (l: Locator, conDedo: boolean) => (conDedo ? l.tap() : l.click());
/** Espera a que lo seleccionado del campo sea esto: [desde, hasta]. Si son iguales, es el cursor. */
const seleccionado = (l: Locator, cual: [number, number]) => expect.poll(() => l.evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd])).toEqual(cual);

test('las dos páginas pasan la revisión de accesibilidad', async ({ page }) => {
  for (const ruta of ['paquete', 'como-paga']) {
    await visit(page, `/panel/muestrario/${ruta}`);
    await revisarAccesibilidad(page);
  }
});

test('tocar y quitar formas: su número, sus montos y el botón', async ({ page, hasTouch }) => {
  await abrir(page, 'elige');
  await expect(page.getByRole('button', { name: 'Elige cómo paga' })).toBeDisabled();

  await tocar(forma(page, 'Tarjeta'), hasTouch);
  await expect(forma(page, 'Tarjeta')).toHaveAttribute('aria-pressed', 'true');
  await expect(montos(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ya pagó $2,100' })).toBeEnabled();

  // Sin el reparto, tocar otra la cambia (crítica 1, 2026-12-15).
  await tocar(forma(page, 'Efectivo'), hasTouch);
  await expect(forma(page, 'Efectivo')).toHaveAttribute('aria-pressed', 'true');
  await expect(forma(page, 'Tarjeta')).toHaveAttribute('aria-pressed', 'false');
  await expect(montos(page)).toHaveCount(0);
  await tocar(forma(page, 'Tarjeta'), hasTouch);

  // «Diferentes formas de pago» prende el reparto: tocar otra la suma, con su número.
  const reparto = page.getByRole('button', { name: 'Diferentes formas de pago' });
  await tocar(reparto, hasTouch);
  await expect(reparto).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Es cortesía', exact: true })).toHaveCount(0); // D-51
  await tocar(forma(page, 'Efectivo'), hasTouch);
  await expect(forma(page, 'Tarjeta')).toHaveAccessibleName(/primera$/);
  await expect(forma(page, 'Efectivo')).toHaveAccessibleName(/segunda$/);
  await expect(montos(page)).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Falta escribir un monto' })).toBeDisabled();

  await tocar(forma(page, 'Transferencia'), hasTouch);
  await expect(forma(page, 'Transferencia')).toHaveAccessibleName(/tercera$/);
  await expect(montos(page)).toHaveCount(3);

  // Al quitar la primera, las otras dos se recorren.
  await tocar(forma(page, 'Tarjeta'), hasTouch);
  await expect(forma(page, 'Tarjeta')).toHaveAttribute('aria-pressed', 'false');
  await expect(forma(page, 'Efectivo')).toHaveAccessibleName(/primera$/);
  await expect(forma(page, 'Transferencia')).toHaveAccessibleName(/segunda$/);
  await expect(montos(page)).toHaveCount(2);

  // Tocarla otra vez regresa a una sola forma: la primera que se tocó, sin montos.
  await tocar(reparto, hasTouch);
  await expect(reparto).toHaveAttribute('aria-pressed', 'false');
  await expect(forma(page, 'Efectivo')).toHaveAttribute('aria-pressed', 'true');
  await expect(forma(page, 'Transferencia')).toHaveAttribute('aria-pressed', 'false');
  await expect(montos(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ya pagó $2,100' })).toBeEnabled();
});

test('escribir en cada campo: las comas, el que se pone solo y cómo va la cuenta', async ({ page, hasTouch }) => {
  await abrir(page, 'dos');
  const [efectivo, tarjeta] = [monto(page, 'en efectivo'), monto(page, 'con tarjeta')];
  // Primero se toca: `pressSequentially` en un campo sin foco pone el cursor al principio, y eso nadie lo hace.
  await tocar(efectivo, hasTouch);
  await efectivo.pressSequentially('1250');
  await expect(efectivo).toHaveValue('1,250');
  await expect(efectivo).toBeFocused();
  await expect(tarjeta).toHaveValue('850');
  await expect(tarjeta).toHaveAccessibleDescription('Se pone solo');
  await expect(cuenta(page)).toHaveText('Cuadra: los montos suman $2,100.');
  await expect(page.getByRole('button', { name: 'Ya pagó $2,100' })).toBeEnabled();

  await tocar(tarjeta, hasTouch);
  await seleccionado(tarjeta, [0, 3]);
  await tarjeta.pressSequentially('900');
  await expect(tarjeta).toHaveValue('900');
  await expect(tarjeta).toHaveAccessibleDescription('');
  await expect(cuenta(page)).toHaveText('Sobran $50: revisa los montos.');
  await expect(page.getByRole('button', { name: 'Sobran $50' })).toBeDisabled();

  await abrir(page, 'tres');
  const transferencia = monto(page, 'por transferencia');
  await expect(transferencia).toHaveValue('600');
  await tocar(transferencia, hasTouch);
  await seleccionado(transferencia, [0, 3]);
  await transferencia.pressSequentially('400');
  await expect(transferencia).toHaveValue('400');
  await expect(cuenta(page)).toHaveText('Faltan $200 para completar los $2,100.');
});

test('quitar una forma y tocar otra: nada de lo escrito regresa solo', async ({ page, hasTouch }) => {
  await abrir(page, 'cuadra');
  await tocar(forma(page, 'Tarjeta'), hasTouch);
  await expect(montos(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ya pagó $2,100' })).toBeEnabled();
  await tocar(forma(page, 'Transferencia'), hasTouch);
  await expect(monto(page, 'en efectivo')).toHaveValue('');
  await expect(monto(page, 'por transferencia')).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Falta escribir un monto' })).toBeDisabled();
});

test.describe('el monto que se pone solo se corrige escribiendo encima', () => {
  for (const entra of ['tocándolo', 'con Tab', 'tocando su renglón'] as const) {
    test(`entrando ${entra}`, async ({ page, hasTouch }) => {
      await abrir(page, 'cuadra');
      const tarjeta = monto(page, 'con tarjeta');
      await expect(tarjeta).toHaveValue('1,100');
      if (entra === 'tocándolo') await tocar(tarjeta, hasTouch);
      else if (entra === 'tocando su renglón') await tocar(page.getByText('Se pone solo'), hasTouch);
      else {
        await monto(page, 'en efectivo').focus();
        await page.keyboard.press('Tab');
      }
      await expect(tarjeta).toBeFocused();
      await seleccionado(tarjeta, [0, 5]);
      await page.keyboard.type('500');
      await expect(tarjeta).toHaveValue('500');
      await expect(cuenta(page)).toHaveText('Faltan $600 para completar los $2,100.');
    });
  }

  test('borrarlo tecla por tecla: se vuelve a llenar y lo que sigue lo reemplaza', async ({ page, hasTouch }) => {
    await abrir(page, 'cuadra');
    const tarjeta = monto(page, 'con tarjeta');
    await tocar(tarjeta, hasTouch);
    await page.keyboard.press('End');
    for (const queda of ['110', '11', '1', '1,100']) {
      await page.keyboard.press('Backspace');
      await expect(tarjeta).toHaveValue(queda);
    }
    await seleccionado(tarjeta, [0, 5]);
    await page.keyboard.type('500');
    await expect(tarjeta).toHaveValue('500');
    // De un golpe (todo seleccionado), igual.
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Backspace');
    await expect(tarjeta).toHaveValue('1,100');
    await page.keyboard.type('700');
    await expect(tarjeta).toHaveValue('700');
  });

  test('si pasa a ponerse solo con el foco dentro, lo que sigue también lo reemplaza', async ({ page }) => {
    await abrir(page, 'tres');
    const tarjeta = monto(page, 'con tarjeta');
    await tarjeta.focus();
    // Safari no le quita el foco al campo al tocar un botón: aquí se toca sin mover el foco.
    await forma(page, 'Transferencia').evaluate((b: HTMLButtonElement) => b.click());
    await expect(tarjeta).toHaveValue('1,600');
    await expect(tarjeta).toBeFocused();
    await seleccionado(tarjeta, [0, 5]);
    await page.keyboard.type('500');
    await expect(tarjeta).toHaveValue('500');
  });

  test('ya dentro, otro toque pone el cursor: no vuelve a seleccionar todo', async ({ page, hasTouch }) => {
    await abrir(page, 'cuadra');
    const tarjeta = monto(page, 'con tarjeta');
    await tocar(tarjeta, hasTouch);
    await seleccionado(tarjeta, [0, 5]);
    // En otro lugar del campo: dos toques seguidos en el mismo punto son un doble toque, que sí selecciona.
    const otro = { position: { x: 70, y: 15 } };
    await (hasTouch ? tarjeta.tap(otro) : tarjeta.click(otro));
    await seleccionado(tarjeta, [3, 3]);
  });
});

test('corregir a media cifra: el cursor se queda donde iba', async ({ page }) => {
  await abrir(page, 'cuadra');
  const efectivo = monto(page, 'en efectivo');
  await efectivo.focus();
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft'); // 1,0|00
  await page.keyboard.press('Backspace');
  await expect(efectivo).toHaveValue('100');
  await seleccionado(efectivo, [1, 1]);
  await page.keyboard.type('5');
  await expect(efectivo).toHaveValue('1,500');
  await seleccionado(efectivo, [3, 3]);
  // La coma no es una cifra: borrar hacia atrás o hacia adelante la brinca, no se atora en ella.
  await page.keyboard.press('ArrowLeft'); // 1,|500
  await page.keyboard.press('Backspace');
  await expect(efectivo).toHaveValue('1,500');
  await seleccionado(efectivo, [1, 1]);
  await page.keyboard.press('Delete');
  await expect(efectivo).toHaveValue('1,500');
  await seleccionado(efectivo, [2, 2]);
  await page.keyboard.press('Delete');
  await expect(efectivo).toHaveValue('100');
  await expect(monto(page, 'con tarjeta')).toHaveValue('2,000');
});

test('la cortesía se prende y se apaga, y tocar una forma la quita', async ({ page, hasTouch }) => {
  await abrir(page, 'una');
  const cortesia = page.getByRole('button', { name: 'Es cortesía', exact: true });
  await tocar(cortesia, hasTouch);
  await expect(cortesia).toHaveAttribute('aria-pressed', 'true');
  await expect(forma(page, 'Efectivo')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByText('$0', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Es cortesía: dárselo' })).toBeEnabled();
  await tocar(cortesia, hasTouch);
  await expect(cortesia).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByText('$2,100', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Elige cómo paga' })).toBeDisabled();
  await tocar(cortesia, hasTouch);
  await tocar(forma(page, 'Transferencia'), hasTouch);
  await expect(cortesia).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: 'Ya pagó $2,100' })).toBeEnabled();
});

test('elegir el paquete: tocándolo y con las flechas, Inicio y Fin, sin pasar por la muestra apagada', async ({ page, hasTouch }) => {
  await visit(page, '/panel/muestrario/paquete');
  const grupo = page.getByRole('radiogroup', { name: 'Qué paquete: Ya tomó la muestra' });
  const paquete = (nombre: string) => grupo.getByRole('radio', { name: new RegExp(`^${nombre}`) });
  const elegido = async (nombre: string) => {
    await expect(paquete(nombre)).toBeChecked();
    await expect(grupo.getByRole('radio', { checked: true })).toHaveCount(1);
  };
  await expect(paquete('Clase muestra')).toBeDisabled();
  await elegido('12 clases');
  await tocar(paquete('8 clases'), hasTouch);
  await elegido('8 clases');
  await paquete('8 clases').focus();
  for (const [tecla, llega] of [
    ['ArrowRight', '12 clases'],
    ['ArrowUp', '8 clases'],
    ['Home', 'Clase suelta'],
    ['ArrowLeft', 'Ilimitado'],
    ['ArrowDown', 'Clase suelta'],
    ['End', 'Ilimitado'],
  ]) {
    await page.keyboard.press(tecla);
    await expect(paquete(llega)).toBeFocused();
    await elegido(llega);
  }
});

test('mientras guarda, nada se puede tocar y lo elegido se queda', async ({ page }) => {
  await abrir(page, 'guardando');
  for (const f of ['Efectivo', 'Tarjeta', 'Transferencia']) {
    await expect(forma(page, f)).toBeDisabled();
    await forma(page, f).click({ force: true });
  }
  await expect(page.getByRole('button', { name: 'Diferentes formas de pago' })).toBeDisabled();
  await expect(montos(page)).toHaveCount(2);
  for (const m of await montos(page).all()) await expect(m).toBeDisabled();
  await expect(forma(page, 'Efectivo')).toHaveAttribute('aria-pressed', 'true');
  await expect(forma(page, 'Tarjeta')).toHaveAttribute('aria-pressed', 'true');
  await expect(forma(page, 'Transferencia')).toHaveAttribute('aria-pressed', 'false');
  await expect(monto(page, 'en efectivo')).toHaveValue('1,000');
  await expect(monto(page, 'con tarjeta')).toHaveValue('1,100');
});

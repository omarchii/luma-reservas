import { expect, test, type Page } from '@playwright/test';
import { CLASES_E2E, COACH_CLASES, DUENA, RECEPCION, datosClases, enClases, revisarAccesibilidad, visit } from './helpers';

// La alumna desde la clase y cancelar su reserva (plan de Hoy y Clases, B8). Computadora: se abre en la lista (p6);
// celular: en su hoja (p5). Lo que cancela va solo en computadora y en orden (Ana ve a Lola en espera antes de que
// otra cancelación la mueva). Sin `clases.devolver` no hay cuenta en las pruebas (Recepción lo trae): lo cubre Vitest.
const lista = (page: Page) => page.locator('[data-vista="clase"]');
const renglon = (page: Page, corto: string) => lista(page).getByRole('button', { name: new RegExp(`^${corto.replace('.', '\\.')}`) });

/** Toca a la alumna («Clara C.») en la lista: en computadora se abre ahí mismo; en celular, en su hoja. */
async function abrirAlumna(page: Page, corto: string, pc: boolean) {
  await renglon(page, corto).click();
  if (pc) {
    await expect(renglon(page, corto)).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    return lista(page);
  }
  const hoja = page.getByRole('dialog');
  await expect(hoja).toBeVisible();
  return hoja;
}

async function abrirCancelar(page: Page, clase: { dia: string; id: string }, corto: string, pila: string) {
  await visit(page, enClases({ dia: clase.dia, clase: clase.id }));
  await (await abrirAlumna(page, corto, true)).getByRole('button', { name: 'Cancelar reserva' }).click();
  const h = page.getByRole('dialog', { name: `¿Cancelar la reserva de ${pila}?` });
  await expect(h).toBeVisible();
  return h;
}

test.describe('Gerencia: lo que muestra', () => {
  test.use({ storageState: DUENA });

  test('su paquete, su salud y su teléfono; en una clase ya empezada no se ofrece cancelar', async ({ page }, info) => {
    const d = datosClases();
    const pc = info.project.name === 'computadora';
    await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
    const fany = await abrirAlumna(page, 'Fany C.', pc);
    await expect(fany.getByText(/^Le quedan \d+ de \d+ clases$/)).toBeVisible();
    await expect(fany.getByText('Algo que cuidar.')).toBeVisible();
    // Lo que hay que cuidar se lee una sola vez: con ella abierta, el renglón solo pone la seña.
    await expect(fany.getByText(CLASES_E2E.salud).filter({ visible: true })).toHaveCount(1);
    await expect(fany.getByRole('link', { name: 'Llamarle a Fany' })).toHaveAttribute('href', /^tel:/);
    await expect(fany.getByRole('link', { name: 'Escribirle a Fany por WhatsApp' })).toHaveAttribute('href', /wa\.me/);
    // Alumnas 15: el registro ya trae «Su ficha» (sale siempre); «Cambiarla», no: la clase ya empezó (solo a tiempo, cambio 26).
    await expect(fany.getByRole('link', { name: 'Su ficha' })).toBeVisible();
    await expect(fany.getByText('Cambiarla')).toHaveCount(0);
    await revisarAccesibilidad(page);
    if (!pc) {
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    // Clara ya llegó. La regla («Llegó»: ni cancelar ni cambiarla) la prueba A7 (accionesDeAlumna, Vitest); aquí la clase
    // ya empezó: nadie se cancela. Se espera su paquete antes de contar el botón, para no contar sobre la `Forma`.
    const clara = await abrirAlumna(page, 'Clara C.', pc);
    // Una a la vez: en computadora, la de Fany se cerró al abrir a Clara.
    if (pc) await expect(renglon(page, 'Fany C.')).toHaveAttribute('aria-expanded', 'false');
    await expect(clara.getByText(/^Le quedan \d+ de \d+ clases$/)).toBeVisible();
    await expect(clara.getByRole('button', { name: 'Cancelar reserva' })).toHaveCount(0);
    if (pc) {
      await renglon(page, 'Clara C.').click();
      await expect(clara.getByText(/^Le quedan \d+ de \d+ clases$/)).toHaveCount(0);
    }
  });

  // En celular el paso de cancelar vive dentro de la hoja de la alumna. Rocío nunca se cancela: no gasta estado.
  test('celular: cancelar cambia la misma hoja y «No, dejarla» regresa', async ({ page }, info) => {
    test.skip(info.project.name !== 'telefono', 'El paso dentro de la hoja es del celular.');
    const d = datosClases();
    await visit(page, enClases({ dia: d.tarde.dia, clase: d.tarde.id }));
    const hoja = await abrirAlumna(page, 'Rocío C.', false);
    await hoja.getByRole('button', { name: 'Cancelar reserva' }).click();
    await expect(page.getByRole('dialog', { name: '¿Cancelar la reserva de Rocío?' })).toBeVisible();
    // «Su clase empieza en …» va solo en computadora (D-52).
    await expect(page.getByText(/^Su clase empieza en/)).toHaveCount(0);
    await revisarAccesibilidad(page);
    await page.getByRole('button', { name: 'No, dejarla' }).click();
    await expect(page.getByRole('dialog').getByText(/^Le quedan \d+ de \d+ clases$/)).toBeVisible();
    // El foco no se pierde al cambiar de paso: queda en el título de la hoja.
    await expect(page.getByRole('heading', { name: 'Rocío Clases' })).toBeFocused();
  });
});

test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });
  test('ve su teléfono, no su salud', async ({ page }, info) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
    const fany = await abrirAlumna(page, 'Fany C.', info.project.name === 'computadora');
    await expect(fany.getByRole('link', { name: 'Llamarle a Fany' })).toBeVisible();
    await expect(fany.getByText('Algo que cuidar')).toHaveCount(0);
    await expect(page.getByText(CLASES_E2E.salud)).toHaveCount(0);
  });
});

test.describe('La coach de la clase', () => {
  test.use({ storageState: COACH_CLASES });
  test('ve su salud, no su teléfono, y no cancela', async ({ page }, info) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
    const fany = await abrirAlumna(page, 'Fany C.', info.project.name === 'computadora');
    await expect(fany.getByText('Algo que cuidar.')).toBeVisible();
    await expect(fany.getByRole('link', { name: /^Llamarle a / })).toHaveCount(0);
    await expect(fany.getByRole('button', { name: 'Cancelar reserva' })).toHaveCount(0);
  });
});

test.describe('Gerencia: cancelar su reserva', () => {
  test.use({ storageState: DUENA });
  test.describe.configure({ mode: 'serial' });
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.'));

  test('si falla, el error va solo y lo elegido se queda', async ({ page, context }) => {
    const h = await abrirCancelar(page, datosClases().tarde, 'Rocío C.', 'Rocío');
    await h.getByRole('radio', { name: /^Se le regresa/ }).click();
    await h.getByRole('radio', { name: 'Cortesía' }).click();
    await context.setOffline(true);
    await h.getByRole('button', { name: 'Sí, cancelar y regresársela' }).click();
    await expect(h.getByRole('alert')).toHaveText('No se pudo cancelar. Revisa tu internet y vuelve a intentar.');
    await expect(h.getByText('Le avisamos a Rocío en su app y por correo.')).toHaveCount(0);
    await expect(h.getByRole('radio', { name: /^Se le regresa/ })).toBeChecked();
    await expect(h.getByRole('radio', { name: 'Cortesía' })).toBeChecked();
    await context.setOffline(false);
    await h.getByRole('button', { name: 'No, dejarla' }).click();
    await expect(h).toBeHidden();
    // Sigue abierta en la lista, y el foco regresa a lo que abrió el cuadro.
    await expect(lista(page).getByRole('button', { name: 'Cancelar reserva' })).toBeFocused();
  });

  test('tarde: «Se le regresa» pide por qué en el lugar de «Su lugar pasa a la lista de espera.»', async ({ page }) => {
    const h = await abrirCancelar(page, datosClases().tarde, 'Ana C.', 'Ana');
    await expect(h.getByText(/^Su clase empieza en .+\. Tú decides qué pasa con ella\.$/)).toBeVisible();
    await expect(h.getByRole('radio', { name: /^Se le descuenta/ })).toBeChecked();
    await expect(h.getByText('Su lugar pasa a la lista de espera.')).toBeVisible();
    await h.getByRole('radio', { name: /^Se le regresa/ }).click();
    await expect(h.getByText('Su lugar pasa a la lista de espera.')).toHaveCount(0);
    await expect(h.getByRole('button', { name: 'Elige por qué' })).toBeDisabled();
    await revisarAccesibilidad(page);
    await h.getByRole('radio', { name: 'Se enfermó' }).click();
    await h.getByRole('button', { name: 'Sí, cancelar y regresársela' }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText('Listo. Se canceló la reserva de Ana y se le regresó su clase.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Deshacer' })).toHaveCount(0);
    await expect(renglon(page, 'Ana C.')).toHaveCount(0);
  });

  test('tarde: «Se le descuenta»', async ({ page }) => {
    const h = await abrirCancelar(page, datosClases().tarde, 'Pía C.', 'Pía');
    await expect(h.getByRole('radio', { name: /^Se le descuenta/ })).toBeChecked();
    await h.getByRole('button', { name: 'Sí, cancelar su reserva' }).click();
    await expect(page.getByText('Listo. Se canceló la reserva de Pía y la clase se le descontó.')).toBeVisible();
  });

  test('Ilimitado: no se le descuenta nada', async ({ page }) => {
    const h = await abrirCancelar(page, datosClases().tarde, 'Ilse C.', 'Ilse');
    await expect(h.getByText('No se le descuenta nada')).toBeVisible();
    await expect(h.getByText('Cuenta como su clase de ese día')).toBeVisible();
    await expect(h.getByRole('radio')).toHaveCount(0);
    await expect(h.getByText(/^Su clase empieza en [^.]+\.$/)).toBeVisible();
    await h.getByRole('button', { name: 'Sí, cancelar su reserva' }).click();
    await expect(page.getByText('Listo. Se canceló la reserva de Ilse.')).toBeVisible();
  });

  test('a tiempo: el aviso y «Listo»', async ({ page }) => {
    const h = await abrirCancelar(page, datosClases().aTiempo, 'Bety C.', 'Bety');
    await expect(h.getByText('Le avisamos a Bety en su app y por correo.')).toBeVisible();
    await expect(h.getByText(/^Su clase empieza en/)).toHaveCount(0);
    await expect(h.getByRole('radio')).toHaveCount(0);
    await revisarAccesibilidad(page);
    await h.getByRole('button', { name: 'Sí, cancelar su reserva' }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText('Listo. Se canceló la reserva de Bety y se le regresó su clase.')).toBeVisible();
    await expect(renglon(page, 'Bety C.')).toHaveCount(0);
  });
});

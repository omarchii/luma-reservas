import { expect, test, type Page } from '@playwright/test';
import { COACH, DUENA, RECEPCION, revisarAccesibilidad, visit } from './helpers';

// Ajustes › Políticas (plan de Ajustes, C5). Lo que guarda va solo en computadora y deja todo como estaba.
const RUTA = '/panel/ajustes/politicas';
const esCel = (p: Page) => (p.viewportSize()?.width ?? 0) < 1024;
const regla = (p: Page, titulo: string) => p.getByRole('main').getByRole('button', { name: new RegExp(`^${titulo}`) });

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });

  test('las 16 reglas del dibujo por grupos: en celular uno abierto a la vez, en computadora todos', async ({ page }) => {
    await visit(page, RUTA);
    await expect(page.getByRole('heading', { level: 1, name: 'Políticas' })).toBeVisible();
    await expect(regla(page, 'Cancela sin perder su clase')).toContainText('Hasta 6 horas antes');
    if (esCel(page)) {
      await expect(regla(page, 'Se puede reservar')).toHaveCount(0);
      await page.getByRole('button', { name: 'Reservar', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Reservar', exact: true })).toHaveAttribute('aria-expanded', 'true');
      await expect(regla(page, 'Se puede reservar')).toContainText('Hasta que empieza');
      await expect(regla(page, 'Cancela sin perder su clase')).toHaveCount(0);
    } else {
      for (const t of ['Se puede reservar', 'Le pedimos llegar', 'Tiempo para tomar un lugar', 'El lugar va por turnos', 'Clases por día', 'Días de pausa por paquete', 'Recordarle su clase', 'Avisarle que su paquete vence', 'Avisarle que le quedan pocas', 'Las metas que se festejan', 'Se puede pasar lista', 'Quien da la clase ve lo de salud']) {
        await expect(regla(page, t)).toBeVisible();
      }
      await expect(page.getByRole('main').getByRole('switch')).toHaveCount(3);
    }
    // «Para seguimiento» no tiene dibujo: no sale.
    await expect(page.getByRole('main').getByText('Para seguimiento')).toHaveCount(0);
    await revisarAccesibilidad(page);
  });

  test('un número: la hoja con − y +, guardar, y de regreso', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Guarda: solo en computadora.');
    await visit(page, RUTA);
    await regla(page, 'Avisarle que le quedan pocas').click();
    const h = page.getByRole('dialog', { name: '¿Con cuántas clases se le avisa?' });
    await expect(h.getByText('Como está hoy')).toBeVisible();
    await expect(h.getByText('Le llega por donde ella eligió.')).toHaveCount(0); // D-54: sin renglón de apoyo
    await expect(h.getByRole('button', { name: 'Cambia el número primero' })).toBeDisabled();
    await h.getByRole('button', { name: 'Más' }).click();
    await expect(h.getByText('Hoy: al llegar a 2')).toBeVisible();
    await revisarAccesibilidad(page, '[role="dialog"]');
    await h.getByRole('button', { name: 'Dejarlo en al llegar a 3' }).click();
    await expect(page.getByText('Listo. Avisarle que le quedan pocas: al llegar a 3.')).toBeVisible();
    await expect(h).toBeHidden();
    await expect(regla(page, 'Avisarle que le quedan pocas')).toContainText('Al llegar a 3');
    await regla(page, 'Avisarle que le quedan pocas').click();
    await h.getByRole('button', { name: 'Menos' }).click();
    await h.getByRole('button', { name: 'Dejarlo en al llegar a 2' }).click();
    await expect(h).toBeHidden();
    await expect(regla(page, 'Avisarle que le quedan pocas')).toContainText('Al llegar a 2');
  });

  test('el «Listo» de un número trae «Deshacer» y lo regresa', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Guarda: solo en computadora.');
    await visit(page, RUTA);
    await regla(page, 'Recordarle su clase').click();
    const h = page.getByRole('dialog', { name: '¿Cuánto antes se le recuerda?' });
    await h.getByRole('button', { name: 'Más' }).click();
    await h.getByRole('button', { name: 'Dejarlo en 4 horas antes' }).click();
    await expect(page.getByText('Listo. Recordarle su clase: 4 horas antes.')).toBeVisible();
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
    await expect(regla(page, 'Recordarle su clase')).toContainText('3 horas antes');
  });

  test('«Cancela sin perder su clase» se ve pero no se cambia (falta el dibujo de «¿Desde cuándo vale?»)', async ({ page }) => {
    await visit(page, RUTA);
    await regla(page, 'Cancela sin perder su clase').click();
    const h = page.getByRole('dialog', { name: '¿Hasta cuándo cancela sin perderla?' });
    await expect(h.getByText('Hasta 6 horas antes')).toBeVisible();
    await expect(h.getByRole('button', { name: 'Menos' })).toBeDisabled();
    await expect(h.getByRole('button', { name: 'Más' })).toBeDisabled();
    await expect(h.getByRole('button', { name: 'Cambia el número primero' })).toBeDisabled();
  });

  test('en la orilla el botón se apaga', async ({ page }) => {
    await visit(page, RUTA);
    if (esCel(page)) await page.getByRole('button', { name: 'Reservar', exact: true }).click();
    await regla(page, 'Se puede reservar').click();
    const h = page.getByRole('dialog', { name: '¿Hasta cuándo se puede reservar?' });
    await expect(h.getByRole('button', { name: 'Menos' })).toBeDisabled();
    await h.getByRole('button', { name: 'Más' }).click();
    await expect(h.getByText('15 min antes', { exact: true })).toBeVisible();
    await h.getByRole('button', { name: 'No, dejarlo así' }).click();
    await expect(h).toBeHidden();
  });

  test('el interruptor cambia al instante y «Deshacer» lo regresa', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Guarda: solo en computadora.');
    await visit(page, RUTA);
    const s = page.getByRole('switch', { name: 'Enseñarle su lugar en la fila' });
    await expect(s).not.toBeChecked();
    await s.click();
    await expect(s).toBeChecked();
    await expect(page.getByText('Listo. Cada alumna ya ve su lugar en la fila.')).toBeVisible();
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
    await expect(s).not.toBeChecked();
  });

  test('metas: elegir cambia el botón; «No, dejarlo así» no guarda', async ({ page }) => {
    await visit(page, RUTA);
    if (esCel(page)) await page.getByRole('button', { name: 'Tu camino', exact: true }).click();
    await regla(page, 'Las metas que se festejan').click();
    const h = page.getByRole('dialog', { name: '¿Qué metas se festejan?' });
    await expect(h.getByText('Son clases tomadas.')).toBeVisible();
    await expect(h.getByRole('button', { name: 'Cambia alguna primero' })).toBeDisabled();
    await h.getByRole('button', { name: '5', exact: true }).click();
    await expect(h.getByRole('button', { name: '5', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(h.getByRole('button', { name: 'Guardar 7 metas' })).toBeEnabled();
    // Con cero, el botón del dibujo, apagado.
    for (const m of ['1', '5', '10', '25', '50', '75', '100']) await h.getByRole('button', { name: m, exact: true }).click();
    await expect(h.getByRole('button', { name: 'Guardar 0 metas' })).toBeDisabled();
    await h.getByRole('button', { name: '5', exact: true }).click();
    await revisarAccesibilidad(page, '[role="dialog"]');
    await h.getByRole('button', { name: 'No, dejarlo así' }).click();
    await expect(h).toBeHidden();
  });

  test('teclado: Enter abre la hoja, Escape la cierra y el foco regresa', async ({ page }) => {
    await visit(page, RUTA);
    const r = regla(page, 'Cancela sin perder su clase');
    await r.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(r).toBeFocused();
  });

  test('si no se pudo cargar: «No se pudo cargar» con «Intentar de nuevo»', async ({ page }) => {
    await visit(page, `${RUTA}?fallar=politicas`);
    await expect(page.getByRole('heading', { name: 'No se pudo cargar' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Intentar de nuevo' })).toBeVisible();
  });
});

test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });

  test('las ve sin poder cambiarlas', async ({ page }) => {
    await visit(page, RUTA);
    await expect(page.getByText('Solo Gerencia las cambia.')).toBeVisible();
    await expect(page.getByRole('main').getByText('Cancela sin perder su clase')).toBeVisible();
    await expect(regla(page, 'Cancela sin perder su clase')).toHaveCount(0);
    if (!esCel(page)) for (const s of await page.getByRole('main').getByRole('switch').all()) await expect(s).toBeDisabled();
    await revisarAccesibilidad(page);
  });
});

test.describe('La coach', () => {
  test.use({ storageState: COACH });

  test('no entra', async ({ page }) => {
    await visit(page, RUTA);
    await expect(page.getByRole('heading', { name: 'Esta parte no está en tu cuenta' })).toBeVisible();
  });
});

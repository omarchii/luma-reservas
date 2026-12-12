import { expect, test } from '@playwright/test';
import { ANCHOS, SIN_CLASES_CEL, SIN_CLASES_COMPU, VENCIDA_COMPU, abrirUnaClase, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Sin clases (${ancho})`, () => {
    // En un reintento el aviso ya no sale (ya quedó anotado).
    test.describe.configure({ retries: 0 });
    test.use({ storageState: ancho === 'cel' ? SIN_CLASES_CEL : SIN_CLASES_COMPU });

    test('el aviso sale una vez (hasta que reciba otro paquete); después, Elegir lugar con el botón apagado', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      await visit(page, '/');
      // El aviso anota que ya salió (una acción del servidor): se espera a que llegue.
      const anotado = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/clase/'));
      await abrirUnaClase(page);
      const aviso = page.getByRole('dialog', { name: esComputadora(page) ? '¿Lista para otra ronda?' : 'Uy, se acabaron tus clases.' });
      await expect(aviso).toBeVisible();
      await expect(aviso.getByRole('link', { name: 'Ver paquetes' })).toBeVisible();
      // El foco queda dentro de la ventana (no se lo gana ningún título de la página).
      await expect(aviso.locator(':focus')).toHaveCount(1);
      await anotado;
      await revisarAccesibilidad(page);
      // «Ahora no» es un `.btn.quieto` del dibujo: sin línea en reposo (bajo 1024, ninguna liga la lleva, D-61).
      const ahoraNo = aviso.getByRole('button', { name: 'Ahora no' });
      const linea = await ahoraNo.evaluate((b) => {
        const s = getComputedStyle(b.querySelector('span')!, '::after');
        return s.display === 'none' ? 'ninguna' : s.transform;
      });
      expect(linea).toBe(esComputadora(page) ? 'matrix(0, 0, 0, 1, 0, 0)' : 'ninguna');
      await ahoraNo.click();
      await expect(page).toHaveURL(/\/\?dia=/);

      await abrirUnaClase(page);
      await expect(page.getByRole('dialog', { name: /se acabaron|otra ronda/ })).toHaveCount(0);
      const p = esComputadora(page) ? page.getByRole('complementary', { name: 'Tu reserva' }) : page.getByRole('dialog');
      const reservar = p.getByRole('button', { name: /Reservar el lugar/ });
      await expect(reservar).toBeDisabled();
      // 4c (f-lug, elegido por el usuario): en la hoja, la frase corta, en un renglón; en la columna cabe la larga.
      const porque = esComputadora(page) ? 'Ya usaste todas tus clases. Con otro paquete apartas este lugar.' : 'Ya no te quedan clases.';
      await expect(p.getByText(porque, { exact: true })).toBeVisible();
      if (!esComputadora(page)) {
        await expect(p.getByText(/Ya usaste todas tus clases/)).toHaveCount(0);
        expect(await p.getByText(porque, { exact: true }).evaluate((el) => Math.round(el.getBoundingClientRect().height))).toBeLessThanOrEqual(21);
      }
      // A5: apagado sin salir del orden de Tab, y nombra su porqué.
      await expect(reservar).toHaveAttribute('aria-disabled', 'true');
      await expect(reservar).not.toHaveAttribute('disabled');
      await expect(reservar).toHaveAccessibleDescription(porque);
      await reservar.focus();
      await expect(reservar).toBeFocused();
      // Se ve igual que con `disabled`: medio apagado, sin pasar a tierra con el cursor encima.
      await expect(reservar).toHaveCSS('opacity', '0.5');
      await expect(reservar).toHaveCSS('cursor', 'not-allowed');
      await reservar.hover();
      await expect(reservar).toHaveCSS('background-color', 'rgb(44, 44, 44)');
      await expect(p.getByRole('link', { name: 'Ver paquetes' })).toBeVisible();
    });
  });
}

test.describe('Paquete vencido con clases sin usar (compu)', () => {
  test.describe.configure({ retries: 0 });
  test.use({ storageState: VENCIDA_COMPU });

  test('«Tu paquete venció.» con su día, sin palomitas ni cuenta (`fin2c`, «suave»)', async ({ page }, info) => {
    test.skip(info.project.name !== 'alumna-computadora', 'Solo computadora: en celular el aviso es el mismo de siempre');
    await visit(page, '/');
    const anotado = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/clase/'));
    await abrirUnaClase(page);
    const aviso = page.getByRole('dialog', { name: 'Tu paquete venció.' });
    await expect(aviso).toBeVisible();
    // La descripción es lo que oye el lector junto al título.
    await expect(aviso).toHaveAccessibleDescription(/^Venció el \d{1,2} de [a-z]+\. Elige el siguiente y aparta tu lugar\.$/);
    await expect(aviso.getByText(/clases tomadas/)).toHaveCount(0);
    await expect(aviso.getByText('¿Lista para otra ronda?')).toHaveCount(0);
    await expect(aviso.getByRole('link', { name: 'Ver paquetes' })).toBeVisible();
    await anotado;
    await revisarAccesibilidad(page);
  });
});

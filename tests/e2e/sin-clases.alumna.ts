import { expect, test } from '@playwright/test';
import { ANCHOS, SIN_CLASES_CEL, SIN_CLASES_COMPU, abrirUnaClase, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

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
      await aviso.getByRole('button', { name: 'Ahora no' }).click();
      await expect(page).toHaveURL(/\/\?dia=/);

      await abrirUnaClase(page);
      await expect(page.getByRole('dialog', { name: /se acabaron|otra ronda/ })).toHaveCount(0);
      const p = esComputadora(page) ? page.getByRole('complementary', { name: 'Tu reserva' }) : page.getByRole('dialog');
      await expect(p.getByRole('button', { name: /Reservar el lugar/ })).toBeDisabled();
      await expect(p.getByText('Ya usaste todas tus clases. Con otro paquete apartas este lugar.')).toBeVisible();
      await expect(p.getByRole('link', { name: 'Ver paquetes' })).toBeVisible();
    });
  });
}

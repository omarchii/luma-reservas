import { expect, test } from '@playwright/test';
import { COACH, DUENA, visit } from './helpers';

test.describe('Inicio (dueña)', () => {
  test.use({ storageState: DUENA });

  test('muestra el saludo, las secciones con su dato y lo último que pasó sin "Ver como"', async ({ page }, info) => {
    // Entrar y salir de "Ver como" cambia la bitácora que ve la otra corrida: solo en computadora.
    test.skip(info.project.name !== 'computadora', 'Solo computadora');
    await visit(page, '/panel/usuarios');
    await page.getByRole('link', { name: /Coach Prueba/ }).click();
    await page.getByRole('button', { name: 'Ver el sistema como Coach Prueba' }).click();
    await expect(page).toHaveURL(/\/panel$/);
    await page.getByRole('region', { name: 'Ver como' }).getByRole('button', { name: 'Volver a mi cuenta' }).click();
    await expect(page.getByRole('region', { name: 'Ver como' })).toHaveCount(0);

    await visit(page, '/panel');
    await expect(page.getByRole('heading', { level: 1, name: /^Buen(os días|as tardes|as noches), Ximena\.$/ })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Por revisar' })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Estudio.*Teléfono/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Equipo.*en tu página/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Galería.*fotos? del estudio/ })).toBeVisible();

    const actividad = page.getByRole('region', { name: 'Lo último que pasó' });
    await expect(actividad).toBeVisible();
    await expect(actividad.getByRole('listitem').first()).toBeVisible();
    await expect(actividad.getByText(/ver el sistema como/i)).toHaveCount(0);
    await expect(actividad.getByText(/modo Ver como/i)).toHaveCount(0);
  });
});

test.describe('Inicio (coach)', () => {
  test.use({ storageState: COACH });

  test('ve su perfil y en qué va su cambio, sin publicar ni secciones ajenas', async ({ page }) => {
    await visit(page, '/panel');
    await expect(page.getByRole('heading', { level: 1, name: /, Coach\.$/ })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Cómo llega tu cambio a la página' }).getByRole('listitem')).toHaveCount(3);
    await expect(page.getByRole('link', { name: 'Editar mi perfil' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Por revisar' })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Lo último que pasó' })).toHaveCount(0);
    await expect(page.getByText('Revisar y publicar')).toHaveCount(0);
  });
});

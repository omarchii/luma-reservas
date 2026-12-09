import { expect, test } from '@playwright/test';
import { COACH, DUENA, visit } from './helpers';

test.describe('Inicio (dueña)', () => {
  test.use({ storageState: DUENA });

  test('muestra el saludo, las secciones con su dato y lo último que pasó sin "Ver como"', async ({ page }, info) => {
    // Entrar y salir de "Ver como" cambia la bitácora que ve la otra corrida: solo en computadora.
    test.skip(info.project.name !== 'computadora', 'Solo computadora');
    await visit(page, '/panel/usuarios');
    await page.getByRole('link', { name: /Coach Prueba/ }).click();
    await page.getByRole('button', { name: 'Ver el panel como Coach Prueba' }).click();
    await expect(page).toHaveURL(/\/panel$/);
    await page.getByRole('region', { name: 'Ver como' }).getByRole('button', { name: 'Salir de esta vista' }).click();
    await expect(page.getByRole('region', { name: 'Ver como' })).toHaveCount(0);

    await visit(page, '/panel');
    await expect(page.getByRole('heading', { level: 1, name: /^Buen(os días|as tardes|as noches), Ximena\.$/ })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Por revisar' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Estudio.*Teléfono/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Equipo.*en tu página/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Galería.*fotos? del estudio/ })).toBeVisible();

    const actividad = page.getByRole('region', { name: 'Lo último que pasó' });
    await expect(actividad).toBeVisible();
    await expect(actividad.getByRole('listitem').first()).toBeVisible();
    await expect(actividad.getByText(/ver el (?:sistema|panel) como/i)).toHaveCount(0);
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

test.describe('Armazón (dueña)', () => {
  test.use({ storageState: DUENA });

  test('en computadora, el buscador va arriba y "Ver mi página" está en Ajustes', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Solo computadora');
    await visit(page, '/panel/avisos');
    // Un solo buscador, en la barra de arriba (ya no en el menú).
    await expect(page.getByRole('button', { name: /^Buscar/ })).toHaveCount(1);
    await expect(page.getByRole('region', { name: 'Barra de arriba' }).getByRole('button', { name: /^Buscar/ })).toBeVisible();
    // «Ver mi página» ya no está en el menú: es un renglón de Ajustes.
    await expect(page.getByRole('navigation', { name: 'Menú principal' }).getByRole('link', { name: /^Ver mi página/ })).toHaveCount(0);
    await visit(page, '/panel/ajustes');
    const web = page.getByRole('link', { name: /Ver mi página/ });
    await expect(web).toBeVisible();
    await expect(web).toHaveAttribute('href', /^https?:\/\/[^/]+/);
    await expect(web).toHaveAttribute('target', '_blank');
    // La barra de abajo del celular no se ve.
    await expect(page.getByRole('navigation', { name: 'Secciones' })).toBeHidden();
  });

  test('en el teléfono, no hay «Más»: la barra es Inicio, Ajustes y Cuenta, y «Ver mi página» está en Ajustes', async ({ page }, info) => {
    test.skip(info.project.name !== 'telefono', 'Solo teléfono');
    await visit(page, '/panel');
    await expect(page.getByRole('navigation', { name: 'Menú principal' })).toBeHidden();
    const barra = page.getByRole('navigation', { name: 'Secciones' });
    await expect(barra.getByRole('link')).toHaveText(['Inicio', 'Ajustes', 'Cuenta']);
    await expect(page.getByRole('button', { name: /^Más/ })).toHaveCount(0);
    await visit(page, '/panel/ajustes');
    const web = page.getByRole('link', { name: /Ver mi página/ });
    await expect(web).toBeVisible();
    await expect(web).toHaveAttribute('target', '_blank');
  });
});

test.describe('Armazón (coach)', () => {
  test.use({ storageState: COACH });

  test('en el teléfono, la barra lleva a Cuenta y no hay «Más»', async ({ page }, info) => {
    test.skip(info.project.name !== 'telefono', 'Solo teléfono');
    await visit(page, '/panel/avisos');
    await expect(page.getByRole('button', { name: /^Más/ })).toHaveCount(0);
    await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Cuenta' }).click();
    await expect(page).toHaveURL(/\/panel\/cuenta$/);
  });

  test('en la computadora, el nombre de abajo lleva a Cuenta', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Solo computadora');
    await visit(page, '/panel/avisos');
    await page.getByRole('link', { name: /, tu cuenta$/ }).click();
    await expect(page).toHaveURL(/\/panel\/cuenta$/);
    await expect(page.getByRole('menu')).toHaveCount(0);
  });
});

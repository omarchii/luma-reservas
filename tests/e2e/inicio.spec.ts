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

  test('en computadora, el buscador va arriba y el menú lleva "Ver mi página"', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Solo computadora');
    // En Avisos y no en Inicio: Inicio tiene su propio botón "Ver mi página".
    await visit(page, '/panel/avisos');
    await expect(page.getByText('Panel del equipo', { exact: true })).toBeVisible();
    // Un solo buscador, en la barra de arriba (ya no en el menú).
    await expect(page.getByRole('button', { name: /^Buscar/ })).toHaveCount(1);
    await expect(page.getByRole('region', { name: 'Barra de arriba' }).getByRole('button', { name: /^Buscar/ })).toBeVisible();
    const web = page.getByRole('link', { name: /^Ver mi página/ });
    await expect(web).toBeVisible();
    await expect(web).toHaveAttribute('href', /^https?:\/\/[^/]+/);
    await expect(web).toHaveAttribute('target', '_blank');
    // La barra de abajo del celular no se ve.
    await expect(page.getByRole('navigation', { name: 'Secciones' })).toBeHidden();
  });

  test('en el teléfono, "Más" lleva "Ver mi página"', async ({ page }, info) => {
    test.skip(info.project.name !== 'telefono', 'Solo teléfono');
    await visit(page, '/panel');
    await expect(page.getByRole('navigation', { name: 'Menú principal' })).toBeHidden();
    await page.getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name: /^Más/ }).click();
    const web = page.getByRole('dialog', { name: 'Más' }).getByRole('link', { name: /^Ver mi página/ });
    await expect(web).toBeVisible();
    await expect(web).toHaveAttribute('target', '_blank');
  });
});

test.describe('Armazón (coach)', () => {
  test.use({ storageState: COACH });

  test('en el teléfono, "Más" lleva Mi cuenta y "Ver mi página"', async ({ page }, info) => {
    test.skip(info.project.name !== 'telefono', 'Solo teléfono');
    await visit(page, '/panel/avisos');
    await page.getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name: /^Más/ }).click();
    const more = page.getByRole('dialog', { name: 'Más' });
    await expect(more.getByRole('link', { name: /Mi cuenta$/ })).toBeVisible();
    const web = more.getByRole('link', { name: /^Ver mi página/ });
    await expect(web).toBeVisible();
    await expect(web).toHaveAttribute('target', '_blank');
    await expect(more.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
  });

  test('en la computadora, el nombre de abajo abre Mi cuenta o Cerrar sesión', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Solo computadora');
    await visit(page, '/panel/avisos');
    await page.getByRole('button', { name: /, tu cuenta$/ }).click();
    const menu = page.getByRole('menu');
    await expect(menu.getByRole('menuitem')).toHaveText(['Mi cuenta', 'Cerrar sesión']);
    await menu.getByRole('menuitem', { name: 'Mi cuenta' }).click();
    await expect(page).toHaveURL(/\/panel\/cuenta$/);
    await expect(page.getByRole('menu')).toHaveCount(0);
  });
});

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
    await page.getByRole('region', { name: 'Ver como' }).getByRole('button', { name: 'Volver a mi panel' }).click();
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

  test('a 1024, con el menú abierto o cerrado y con la letra más grande, «Tu cambio» no tapa su tarjeta', async ({ page, context }, info) => {
    test.skip(info.project.name !== 'computadora', 'Solo computadora');
    await page.setViewportSize({ width: 1024, height: 768 });
    await visit(page, '/panel');
    const perfil = page.getByRole('region', { name: /^(Tu perfil está completo|A tu perfil le falta algo)\.$/ });
    const cambio = page.getByRole('region', { name: 'Tu cambio' });
    /** Nada de su tarjeta (el título, las pastillas, el botón) se sale de ella, y «Tu cambio» no se le encima. */
    const cabe = async (cual: string) => {
      // Todo en una sola medida: al cerrar el menú el contenido se recorre unos píxeles mientras aparece.
      const { seSale, seEnciman } = await perfil.evaluate((suya, otra) => {
        const a = suya.getBoundingClientRect();
        const b = otra!.getBoundingClientRect();
        const derecha = Math.max(...[...suya.querySelectorAll('*')].map((e) => e.getBoundingClientRect().right));
        return { seSale: Math.max(0, Math.round(derecha - a.right)), seEnciman: b.left < a.right && b.top < a.bottom };
      }, await cambio.elementHandle());
      expect(seSale, `${cual}: cuántos px se sale de su tarjeta lo de adentro`).toBe(0);
      expect(seEnciman, `${cual}: las dos tarjetas se enciman`).toBe(false);
    };
    await cabe('menú abierto');
    await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
    await cabe('menú abierto, letra más grande');
    await page.getByRole('button', { name: 'Cerrar el menú' }).click();
    await expect(page.getByRole('button', { name: 'Abrir el menú' })).toHaveAttribute('aria-expanded', 'false');
    await cabe('menú cerrado, letra más grande');
    await page.evaluate(() => void delete document.documentElement.dataset.letra);
    await cabe('menú cerrado');
    await context.clearCookies({ name: 'luma_menu' });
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

  // Alumnas: tarea 5, ya tiene pantalla: con Clases y Alumnas, Gerencia tiene cinco partes y aparece «Más» (spec 4).
  test('en el teléfono, la barra es Inicio, Clases, Alumnas y «Más», y «Ver mi página» está en Ajustes', async ({ page }, info) => {
    test.skip(info.project.name !== 'telefono', 'Solo teléfono');
    await visit(page, '/panel');
    await expect(page.getByRole('navigation', { name: 'Menú principal' })).toBeHidden();
    const barra = page.getByRole('navigation', { name: 'Secciones' });
    await expect(barra.getByRole('link')).toHaveText(['Inicio', 'Clases', 'Alumnas']);
    await expect(barra.getByRole('button', { name: /^Más/ })).toBeVisible();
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

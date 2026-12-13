import { expect, test } from '@playwright/test';
import { DUENA, INICIO_PUESTO_DATOS, REDES, inicioListo, revisarAccesibilidad, visit } from './helpers';

// El Inicio de un puesto sin clases ni alumnas (spec del panel, parte 2, 5.3; plan de Ajustes, E1).
// Solo mira: corre en los dos anchos.
test.skip(!INICIO_PUESTO_DATOS, 'Sus cuentas no están (la red sola, CAPTURAS_PERMISOS o CAPTURAS_AJUSTES)');

test.describe('Sofi, de un puesto sin clases ni alumnas', () => {
  test.use({ storageState: REDES });

  test('saludo sin frase, sus tres círculos, sin «Te esperan» y los renglones de abajo', async ({ page }) => {
    await visit(page, '/panel');
    await inicioListo(page);
    await expect(page.getByRole('heading', { level: 1, name: /Sofi\.$/ })).toBeVisible();
    const main = page.getByRole('main');
    const hacer = main.getByRole('region', { name: 'Hacer algo' });
    await expect(hacer.getByRole('link')).toHaveText(['Galería', 'Equipo', 'Estudio']);
    await expect(hacer.getByRole('link', { name: 'Galería' })).toHaveAttribute('href', '/panel/galeria');
    await expect(hacer.getByRole('link', { name: 'Equipo' })).toHaveAttribute('href', '/panel/equipo');
    await expect(hacer.getByRole('link', { name: 'Estudio' })).toHaveAttribute('href', '/panel/estudio');
    await expect(main.getByRole('heading', { name: /^Te esperan/ })).toHaveCount(0);
    await expect(main.getByText('Nada te espera')).toHaveCount(0);
    // Su caja sigue montada (con la hoja, en su portal), vacía y sin ocupar lugar.
    await expect(main.locator('[data-te-esperan]')).toBeEmpty();
    // `toBeHidden` también da por oculta una caja vacía de tamaño cero: aquí se mira la regla que de verdad la esconde
    // (`has-[>[data-te-esperan]:empty]:hidden`, dia.tsx), la de su contenedor, con `display: none` calculado.
    await expect(main.locator('[data-te-esperan]').locator('xpath=..')).toHaveCSS('display', 'none');
    await expect(main.getByText('Tu panel enseña lo que tu cuenta deja ver')).toBeVisible();
    await expect(main.getByText('Si te falta algo para tu trabajo, pídeselo a Gerencia.')).toBeVisible();
    // «Hay N cambios por publicar», con el mismo número que la publicación; sin botón.
    const { count } = (await (await page.request.get('/api/publicacion')).json()) as { count: number };
    const renglon = main.getByText(/^Hay \d+ cambios? por publicar$/);
    if (count > 0) {
      await expect(renglon).toHaveText(count === 1 ? 'Hay 1 cambio por publicar' : `Hay ${count} cambios por publicar`);
      await expect(main.getByText('Los publica Gerencia')).toBeVisible();
    } else {
      await expect(renglon).toHaveCount(0);
      await expect(main.getByRole('heading', { name: 'Tu página' })).toHaveCount(0);
    }
    await expect(main.getByRole('button', { name: /Publicar|Revisar/ })).toHaveCount(0);
    // Nada de lo de Gerencia, Recepción o Coach.
    await expect(main.getByRole('heading', { name: /^Para celebrar hoy/ })).toHaveCount(0);
    await revisarAccesibilidad(page);
    await hacer.getByRole('link', { name: 'Galería' }).click();
    await expect(page).toHaveURL(/\/panel\/galeria$/);
  });
});

test.describe('Gerencia no cambia', () => {
  test.use({ storageState: DUENA });
  test('sin Galería, Equipo ni Estudio en «Hacer algo» y sin los renglones de abajo', async ({ page }) => {
    await visit(page, '/panel');
    await inicioListo(page);
    await expect(page.getByRole('main').getByRole('region', { name: 'Hacer algo' }).getByRole('link', { name: 'Galería', exact: true })).toHaveCount(0);
    await expect(page.getByRole('main').getByText('Tu panel enseña lo que tu cuenta deja ver')).toHaveCount(0);
  });
});

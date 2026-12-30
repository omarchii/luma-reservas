import { expect, test } from '@playwright/test';
import { COACH, DUENA, datosAlumnas, ready, revisarAccesibilidad, visit } from './helpers';
import { detener, senal } from './senal-comun';

// Reportes › Paquetes, la página de verdad (con lo que haya en la base) y su vista en el muestrario, con los números del dibujo.
test.skip(!!process.env.CAPTURAS, 'Las fotos van en capturas-reportes.spec.ts');

const PAQUETES = '/panel/reportes/paquetes';
const muestra = (estado: string) => `/panel/muestrario/reportes?parte=paquetes&estado=${estado}`;

test.describe('con Gerencia', () => {
  test.use({ storageState: DUENA });

  test('escoger el periodo cambia la dirección y «No renovaron»; «Todavía a tiempo» sigue siendo de hoy', async ({ page }) => {
    await visit(page, PAQUETES);
    await expect(page.getByRole('heading', { level: 1, name: 'Paquetes' })).toBeVisible();
    const periodo = page.locator('main header button[aria-haspopup="dialog"]').filter({ hasNotText: 'Bajar todo' });
    const hoy = page.getByRole('region', { name: /^Todavía a tiempo · hoy/ });
    const no = page.getByRole('heading', { level: 2, name: /^No renovaron/ });
    await expect(periodo).toHaveText('Este mes');
    await expect(no).toHaveText(/^No renovaron · este mes/);
    const deHoy = await hoy.innerText();

    await periodo.click();
    await page.getByRole('dialog').getByRole('button', { name: /^Esta semana/ }).click();
    await expect(page).toHaveURL(/\/paquetes\?semana=\d{4}-\d{2}-\d{2}$/);
    await expect(periodo).toHaveText('Esta semana');
    await expect(no).toHaveText(/^No renovaron · esta semana/);
    expect(await hoy.innerText()).toBe(deHoy);

    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`${PAQUETES}$`));
    await expect(no).toHaveText(/^No renovaron · este mes/);
  });

  test('la rueda y «No renovaron» son de sus fechas: el día en que se le acabó a Miriam, hace 40', async ({ page }) => {
    // Su 8 venció ese día y no compró otro (scripts/e2e-prepare.ts, «No han vuelto»). Es la única.
    const dia = new Date(Date.parse(`${datosAlumnas().hoy}T12:00:00Z`) - 40 * 86_400_000).toISOString().slice(0, 10);
    const renovacion = page.getByRole('region', { name: 'Renovación', exact: true });
    const no = page.getByRole('region', { name: /^No renovaron · ese día/ });
    await visit(page, `${PAQUETES}?desde=${dia}&hasta=${dia}`);
    await expect(renovacion).toContainText(/0\s%0 de 1/);
    await expect(renovacion.getByRole('listitem')).toHaveText(['Renovaron0', 'No renovaron1']);
    await expect(no.getByRole('listitem')).toHaveCount(1);
    await expect(no.getByRole('listitem')).toContainText('Miriam Cocom');

    // Antes de que hubiera nada: el renglón en lugar de la rueda.
    await visit(page, `${PAQUETES}?desde=2025-01-06&hasta=2025-01-07`);
    await expect(renovacion).toContainText('Ningún paquete se acabó en esas fechas.');
    await expect(renovacion.getByRole('listitem')).toHaveCount(0);
  });

  test('al escoger un periodo, la misma señal que en Clases: la rueda, lo de antes atenuado y «Está tardando…»', async ({ page }) => {
    await page.clock.install();
    await visit(page, PAQUETES);
    const [servidor, s] = [await detener(page, 'semana='), senal(page)];
    const no = page.getByRole('heading', { level: 2, name: /^No renovaron/ });
    await s.boton.click();
    await page.getByRole('dialog').getByRole('button', { name: /^Esta semana/ }).click();
    await servidor.llego();
    await s.tarde('Esta semana');
    await expect(no).toHaveText(/^No renovaron · este mes/);
    await page.clock.fastForward(10_000);
    await expect(s.tardando).toBeVisible();
    await expect(s.estado).toHaveText('Está tardando…');
    await s.boton.click();
    await page.getByRole('dialog').getByRole('button', { name: /^Este mes/ }).click();
    await s.quieta('Este mes');
    await expect(s.tardando).toHaveCount(0);
    await servidor.soltar();
    await s.boton.click();
    await page.getByRole('dialog').getByRole('button', { name: /^Esta semana/ }).click();
    await expect(no).toHaveText(/^No renovaron · esta semana/);
    await s.quieta('Esta semana');
  });

  test('si no carga, lo dice', async ({ page }) => {
    await visit(page, `${PAQUETES}?fallar=pagina`);
    await expect(page.getByRole('heading', { level: 1, name: 'Paquetes' })).toBeVisible();
    await expect(page.getByText('No pudimos cargar los reportes')).toBeVisible();
  });

  test('«Ver las 9» abre la lista en su lugar y el foco va a la sexta', async ({ page }) => {
    await visit(page, muestra('paq-feb'));
    const lista = page.getByRole('region', { name: /^Todavía a tiempo · hoy, 9/ });
    await expect(lista.getByRole('listitem')).toHaveCount(5);
    await lista.getByRole('button', { name: 'Ver las 9' }).click();
    await expect(lista.getByRole('listitem')).toHaveCount(9);
    await expect(lista.getByRole('listitem').nth(5)).toBeFocused();
    await expect(lista.getByRole('link', { name: 'Llamarle a Karla' })).toHaveAttribute('href', 'tel:+529983017782');
  });

  test('sin fallas de accesibilidad', async ({ page }) => {
    for (const estado of ['paq-feb', 'paq-ene', 'paq-vac']) {
      await visit(page, muestra(estado));
      await revisarAccesibilidad(page);
    }
  });
});

test.describe('con Coach', () => {
  test.use({ storageState: COACH });
  test('sin el permiso de Reportes, no entra', async ({ page }) => {
    await page.goto(PAQUETES);
    await ready(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Esta parte no está en tu cuenta' })).toBeVisible();
  });
});

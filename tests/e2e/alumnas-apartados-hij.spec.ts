import { expect, test } from '@playwright/test';
import { abrirReservarle, alPasoDePaquetes, aUnaClase, esAlta, esPaquetes, sinPaquetes } from './apartados-hij';
import { DUENA } from './helpers';

/*
 * Lo apartado de Alumnas, grupos H y J (dibujo aprobado el 2026-12-12, `alumnas-apartados-2026-12-12`). Ninguna guarda: el
 * alta que se manda se corta antes de llegar al servidor.
 */
test.describe.configure({ retries: 0 });
test.use({ storageState: DUENA });

test.describe('H · Alumna nueva, el paso de los paquetes', () => {
  test('cargando: seis huesos con la forma de los paquetes; se puede seguir sin paquete', async ({ page }) => {
    // Las acciones del servidor van en fila: si la primera lectura (al abrir) se detiene, tampoco llega la del correo. Se ve
    // cargando al volver a intentar: la primera se corta y la segunda se detiene.
    let soltar = () => {};
    const espera = new Promise<void>((r) => (soltar = r));
    let detener = false;
    await page.route('**/*', async (route) => {
      if (esPaquetes(route) && !detener) return route.abort('internetdisconnected');
      if (esPaquetes(route)) await espera;
      await route.continue().catch(() => {});
    });
    const h = await alPasoDePaquetes(page);
    detener = true;
    await h.getByRole('button', { name: 'Intentar de nuevo' }).click();
    await expect(h.locator('[data-hueso]')).toHaveCount(6);
    await expect(h.getByRole('button', { name: 'Seguir: cómo paga' })).toBeDisabled();
    await expect(h.getByRole('button', { name: 'Sin paquete por ahora' })).toBeEnabled();
    await expect(h.getByRole('button', { name: 'Regresar' })).toBeVisible();
    soltar();
    await expect(h.getByRole('radio', { name: /^12 clases/ })).toBeVisible();
  });

  test('no se pudieron cargar: ícono y letra con «Intentar de nuevo»; se puede seguir sin paquete', async ({ page }) => {
    let cortar = true;
    await page.route('**/*', async (route) => {
      if (cortar && esPaquetes(route)) return route.abort('internetdisconnected');
      await route.continue();
    });
    const h = await alPasoDePaquetes(page);
    await expect(h.getByRole('alert')).toHaveText('No se pudieron cargar los paquetes. Revisa tu internet y vuelve a intentar.');
    await expect(h.getByRole('button', { name: 'Sin paquete por ahora' })).toBeEnabled();
    await expect(h.getByRole('button', { name: 'Seguir: cómo paga' })).toBeDisabled();
    cortar = false;
    await h.getByRole('button', { name: 'Intentar de nuevo' }).click();
    await expect(h.getByRole('radio', { name: /^12 clases/ })).toBeVisible();
  });

  test('sin paquetes a la venta: el único camino es «Darla de alta sin paquete» (punto 14)', async ({ page }) => {
    await page.route('**/*', async (route) => (esPaquetes(route) ? sinPaquetes(route) : route.continue()));
    const h = await alPasoDePaquetes(page);
    await expect(h.getByRole('heading', { name: 'No hay paquetes a la venta' })).toBeVisible();
    await expect(h.getByRole('button', { name: 'Darla de alta sin paquete' })).toBeEnabled();
    await expect(h.getByRole('button', { name: 'Seguir: cómo paga' })).toHaveCount(0);
    await expect(h.getByRole('button', { name: 'Sin paquete por ahora' })).toHaveCount(0);
    await expect(h.getByRole('button', { name: 'Regresar' })).toBeVisible();
  });

  test('«Sin paquete por ahora» guardando: «Dándola de alta…», los paquetes apagados y sin «Regresar»', async ({ page }) => {
    let soltar = () => {};
    const espera = new Promise<void>((r) => (soltar = r));
    await page.route('**/*', async (route) => {
      // El alta no llega al servidor: se detiene y luego se corta.
      if (esAlta(route)) {
        await espera;
        return route.abort('internetdisconnected').catch(() => {});
      }
      await route.continue();
    });
    const h = await alPasoDePaquetes(page);
    await expect(h.getByRole('radio', { name: /^12 clases/ })).toBeVisible();
    await h.getByRole('button', { name: 'Sin paquete por ahora' }).click();
    await expect(h.getByRole('button', { name: 'Dándola de alta…' })).toBeVisible();
    await expect(h.getByRole('button', { name: 'Seguir: cómo paga' })).toBeDisabled();
    await expect(h.getByRole('radio', { name: /^12 clases/ })).toBeDisabled();
    await expect(h.getByRole('button', { name: 'Regresar' })).toHaveCount(0);
    soltar();
    await expect(h.getByRole('alert')).toBeVisible();
  });
});

test.describe('J · Reservarle desde la ficha', () => {
  test('paso 1: en su renglón, lo que ya tiene reservado con día y hora; paso 2: «¿En qué lugar?» sin su renglón', async ({ page }) => {
    const h = await abrirReservarle(page);
    await expect(h.getByRole('heading', { name: '¿A qué clase?' })).toBeVisible();
    const ya = h.getByText(/^(Hoy \d{1,2}:\d{2} [AP]M|\S{3} \d{1,2}(?: \S{3})?, \d{1,2}:\d{2} [AP]M)(?: · .+)?$/);
    await expect(ya).toBeVisible();
    await expect(h.locator('svg.lucide-calendar-check')).toHaveCount(1);
    const nombre = ((await h.locator('b').first().textContent()) ?? '').trim();
    expect(nombre).not.toBe('');
    await aUnaClase(h);
    await expect(h.getByRole('heading', { name: '¿En qué lugar?' })).toBeVisible();
    await expect(h.getByText(nombre, { exact: true })).toHaveCount(0);
    await expect(h.getByRole('button', { name: 'Elige un lugar' })).toBeDisabled();
    await h.getByRole('button', { name: 'Regresar' }).click();
    await expect(h.getByRole('heading', { name: '¿A qué clase?' })).toBeVisible();
  });
});

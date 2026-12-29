import { expect, test, type Page } from '@playwright/test';
import { COACH, DUENA, ready, revisarAccesibilidad, visit } from './helpers';

// Reportes › Clases, la página de verdad (con lo que haya en la base) y sus piezas en el muestrario, con los números del dibujo.
test.skip(!!process.env.CAPTURAS, 'Las fotos van en capturas-reportes.spec.ts');

const CLASES = '/panel/reportes/clases';
const muestra = (estado: string) => `/panel/muestrario/reportes?parte=clases&estado=${estado}`;
/** El botón del periodo: el único de la cabeza. */
const periodo = (page: Page) => page.locator('main header').getByRole('button');
const hoja = (page: Page) => page.getByRole('dialog');

test.describe('con Gerencia', () => {
  test.use({ storageState: DUENA });

  test('escoger el periodo cambia la dirección, y Atrás regresa al de antes', async ({ page }) => {
    await visit(page, CLASES);
    await expect(page.getByRole('heading', { level: 1, name: 'Clases' })).toBeVisible();
    await expect(periodo(page)).toHaveText('Este mes');

    await periodo(page).click();
    await expect(hoja(page).getByRole('button', { name: /^Este mes/ })).toHaveAttribute('aria-pressed', 'true');
    await hoja(page).getByRole('button', { name: /^Esta semana/ }).click();
    await expect(page).toHaveURL(/\/clases\?semana=\d{4}-\d{2}-\d{2}$/);
    await expect(periodo(page)).toHaveText('Esta semana');
    await expect(hoja(page)).toHaveCount(0);

    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`${CLASES}$`));
    await expect(periodo(page)).toHaveText('Este mes');

    // El mismo que ya se ve: solo se cierra.
    await periodo(page).click();
    await hoja(page).getByRole('button', { name: /^Este mes/ }).click();
    await expect(hoja(page)).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`${CLASES}$`));
  });

  test('dos fechas: hasta hoy y de un año o menos', async ({ page }) => {
    await visit(page, CLASES);
    await periodo(page).click();
    await hoja(page).getByRole('button', { name: /^Otras fechas/ }).click();
    const [del, al] = [hoja(page).getByLabel('Del', { exact: true }), hoja(page).getByLabel('Al', { exact: true })];
    const hoy = (await al.getAttribute('max'))!;
    const hace = (dias: number) => new Date(Date.parse(`${hoy}T12:00:00Z`) - dias * 86_400_000).toISOString().slice(0, 10);
    await expect(hoja(page).getByRole('button', { name: 'Escoge los dos días' })).toBeDisabled();

    await al.fill(hace(-1)); // mañana no entra
    await expect(al).toHaveValue('');
    await al.fill(hoy);
    await del.fill(hace(366));
    await expect(hoja(page).getByRole('alert')).toHaveText('Escoge un año o menos.');
    await expect(hoja(page).getByRole('button', { name: 'Ver estas fechas' })).toBeDisabled();

    await del.fill(hace(9));
    await expect(hoja(page).getByRole('alert')).toHaveCount(0);
    await hoja(page).getByRole('button', { name: /^Ver del / }).click();
    await expect(page).toHaveURL(new RegExp(`\\?desde=${hace(9)}&hasta=${hoy}$`));
    await expect(periodo(page)).toHaveText(/^\d{1,2} [a-z]{3}( \d{4})? a |^\d{1,2} a /);
  });

  test('sin calendario del aparato, la fecha se teclea: a medio año no borra la otra, y vale al salir o con Enter', async ({ page }) => {
    await page.addInitScript(() => {
      HTMLInputElement.prototype.showPicker = () => {
        throw new DOMException('Sin calendario', 'NotAllowedError');
      };
    });
    await visit(page, CLASES);
    await periodo(page).click();
    await hoja(page).getByRole('button', { name: /^Otras fechas/ }).click();
    const [del, al] = ['Del', 'Al'].map((n) => hoja(page).getByLabel(n, { exact: true }));
    // Día y mes iguales: el campo los pide en el orden del idioma del navegador, y así da lo mismo.
    const ano = Number((await al.getAttribute('max'))!.slice(0, 4)) - 1;
    const dia = (n: number, a = ano) => `${a}-${String(n).padStart(2, '0')}-${String(n).padStart(2, '0')}`;
    const tecleado = (n: number, a = ano) => `${String(n).padStart(2, '0').repeat(2)}${a}`;

    await hoja(page).getByRole('button', { name: /^Del\. Elegir/ }).click();
    await expect(del).toBeFocused();
    await del.pressSequentially(tecleado(3));
    await expect(del).toHaveValue(dia(3));
    await hoja(page).getByRole('button', { name: /^Al\. Elegir/ }).click();
    await expect(al).toBeFocused();
    await al.pressSequentially(tecleado(5));
    await expect(al).toHaveValue(dia(5));
    await expect(del).toHaveValue(dia(3));
    await al.press('Enter');
    await expect(del).toHaveValue(dia(3));
    const ver = hoja(page).getByRole('button', { name: /^Ver del / });
    await expect(ver).toBeEnabled();

    // Una que no ha llegado no se queda; una anterior a «Del» sí, y vacía la otra al salir, no antes.
    await al.fill(dia(12, ano + 2));
    await expect(hoja(page).getByRole('button', { name: 'Escoge los dos días' })).toBeDisabled();
    await al.press('Enter');
    await expect(al).toHaveValue(dia(5));
    await al.fill(dia(2));
    await expect(del).toHaveValue(dia(3));
    await al.blur();
    await expect(del).toHaveValue('');
    await del.focus(); // entra a su primera parte
    await del.pressSequentially(tecleado(1));
    await ver.click(); // sin salir antes del campo
    await expect(page).toHaveURL(new RegExp(`\\?desde=${dia(1)}&hasta=${dia(2)}$`));
  });

  test('con teclado: el foco entra a cada paso, y Escape cierra y lo regresa al botón', async ({ page }) => {
    const paso = (nombre: string) => hoja(page).getByRole('group', { name: nombre, exact: true });
    await visit(page, CLASES);
    await periodo(page).focus();
    await page.keyboard.press('Enter');
    await hoja(page).getByRole('button', { name: /^Otras fechas/ }).press('Enter');
    await expect(paso('Otras fechas')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(hoja(page)).toHaveCount(0);
    await expect(periodo(page)).toBeFocused();
    await expect(page).toHaveURL(new RegExp(`${CLASES}$`));

    await visit(page, muestra('p5-lista')); // abre ya en la lista, con «Otro mes»
    await hoja(page).getByRole('button', { name: /^Otro mes/ }).press('Enter');
    await expect(paso('Otro mes')).toBeFocused();
  });

  test('si no carga, lo dice y se puede intentar de nuevo; Atrás regresa al periodo que sí cargó', async ({ page }) => {
    const error = page.getByText('No pudimos cargar los reportes');
    await visit(page, CLASES);
    // Sin volver a cargar la página, como al escoger un periodo.
    await page.evaluate((a) => (window as unknown as { next: { router: { push(a: string): void } } }).next.router.push(a), `${CLASES}?fallar=pagina`);
    await expect(error).toBeVisible();
    const otraVez = page.waitForRequest((r) => r.url().includes('fallar=pagina') && r.url().includes('_rsc'));
    await page.getByRole('button', { name: 'Intentar de nuevo' }).click();
    await otraVez;
    await expect(error).toBeVisible();
    await page.goBack();
    await expect(error).toHaveCount(0);
    await expect(periodo(page)).toHaveText('Este mes');
  });

  test('la rejilla con teclado y con el ratón', async ({ page }, info) => {
    await visit(page, muestra('clases'));
    const rejilla = page.getByRole('grid', { name: 'Ocupación por día y hora' });
    const detalle = page.getByText(/· 2 clases ·/);
    await expect(detalle).toHaveText('100 % · 10 de 10 · 2 clases · Mary Tere · sin faltas');
    await rejilla.getByRole('button', { name: /^Lunes, 8:00 AM/ }).focus();
    await page.keyboard.press('ArrowDown');
    await expect(rejilla.getByRole('button', { name: /^Lunes, 9:00 AM/ })).toBeFocused();
    await expect(detalle).toHaveText('90 % · 9 de 10 · 2 clases · Mary Tere · 1 falta');
    await page.keyboard.press('End');
    await expect(rejilla.getByRole('button', { name: /^Sábado, 9:00 AM/ })).toBeFocused();
    if (info.project.name === 'computadora') await rejilla.getByRole('button', { name: /^Jueves, 10:00 AM/ }).hover();
    else await rejilla.getByRole('button', { name: /^Jueves, 10:00 AM/ }).tap();
    await expect(detalle).toHaveText('40 % · 4 de 10 · 2 clases · Ross · 1 falta');
  });

  test('de 600 a 700 px, el aro de Ocupación va arriba de su texto; desde 701, a un lado', async ({ page }) => {
    const numeros = page.getByRole('region', { name: 'Los números del periodo' });
    const [aro, texto] = [numeros.getByText('79 %', { exact: true }), numeros.getByText('Ocupación', { exact: true })];
    await visit(page, muestra('clases'));
    for (const [ancho, arriba] of [[600, true], [700, true], [701, false], [768, false]] as const) {
      await page.setViewportSize({ width: ancho, height: 900 });
      const [a, t] = [(await aro.boundingBox())!, (await texto.boundingBox())!];
      expect(a.y + a.height <= t.y, `arriba, a ${ancho}`).toBe(arriba);
      expect(a.x + a.width <= t.x, `a un lado, a ${ancho}`).toBe(!arriba);
    }
  });

  test('una coach a la vez, y las siete que repiten', async ({ page }) => {
    await visit(page, muestra('per-feb'));
    await page.getByRole('button', { name: /Andy/ }).click();
    await expect(page.getByRole('table', { name: 'Las horas de Andy' })).toBeVisible();
    await page.getByRole('button', { name: /Ross/ }).click();
    await expect(page.getByRole('table', { name: 'Las horas de Ross' })).toBeVisible();
    await expect(page.getByRole('table', { name: 'Las horas de Andy' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Ver las 7' }).click();
    await expect(page.getByText('Elena Koh')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ver las 7' })).toHaveCount(0);
  });

  test('sin fallas de accesibilidad', async ({ page }) => {
    for (const estado of ['coach-abierta', 'p3', 'per', 'per-largo', 'p5-meses']) {
      await visit(page, muestra(estado));
      await revisarAccesibilidad(page);
    }
  });
});

test.describe('con Coach', () => {
  test.use({ storageState: COACH });
  test('sin el permiso de Reportes, no entra', async ({ page }) => {
    await page.goto(CLASES);
    await ready(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Esta parte no está en tu cuenta' })).toBeVisible();
  });
});

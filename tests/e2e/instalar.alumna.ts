import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, aireDelError, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';
import { INSTAGRAM, IPAD, IPHONE, IPHONE_18, IPHONE_27, ofrecerInstalar } from './paginas-comun';

const FIN = 'Ábrela desde tu inicio. Te pedirá entrar una vez.';

/** Sin menú ni barra: ni con cuenta ni sin ella. */
async function sinArmazon(page: Page) {
  await expect(page.getByRole('navigation', { name: 'Secciones' })).toHaveCount(0);
  await expect(page.getByRole('complementary', { name: 'Menú' })).toHaveCount(0);
}

test.describe('Android (el teléfono de las pruebas)', () => {
  test.beforeEach(({ page }) => {
    test.skip(esComputadora(page), 'Los pasos son del celular');
  });

  test('sin el botón: los tres toques y «Ábrela desde tu inicio»', async ({ page }) => {
    await visit(page, '/instalar');
    await expect(page.getByRole('heading', { level: 1, name: 'Pon LÜMA en tu inicio.' })).toBeVisible();
    await expect(page.getByText('En Android · 3 toques')).toBeVisible();
    await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(3);
    await expect(page.getByText(FIN)).toBeVisible();
    await sinArmazon(page);
    await revisarAccesibilidad(page);
  });

  test('con el botón: «Instalar LÜMA» abre la ventana del teléfono y, si dice que sí, ya está', async ({ page }) => {
    await visit(page, '/instalar');
    await ofrecerInstalar(page);
    await expect(page.getByText('En Android · 1 toque')).toBeVisible();
    await expect(page.getByText(FIN)).toBeVisible();
    const ayuda = page.getByRole('button', { name: '¿No pasa nada al tocarlo?' });
    await ayuda.click();
    await expect(ayuda).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByText('Toca los tres puntos de tu navegador y elige «Instalar app» o «Agregar a pantalla principal».')).toBeVisible();
    await revisarAccesibilidad(page);

    await page.getByRole('button', { name: 'Instalar LÜMA' }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __instalo?: boolean }).__instalo)).toBe(true);
    await expect(page.getByText('Ya tienes LÜMA en tu inicio.')).toBeVisible();
  });

  test('si el ofrecimiento ya se gastó (la barrita de Chrome), el botón cae a los pasos', async ({ page }) => {
    await visit(page, '/instalar');
    await page.evaluate(() => {
      const e = new Event('beforeinstallprompt') as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
      e.prompt = () => Promise.reject(new DOMException('ya se usó', 'InvalidStateError'));
      e.userChoice = new Promise(() => undefined);
      window.dispatchEvent(e);
    });
    await page.getByRole('button', { name: 'Instalar LÜMA' }).click();
    await expect(page.getByText('En Android · 3 toques')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Instalar LÜMA' })).toHaveCount(0);
    await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(3);
  });

  test('ya instalada: lo dice y lleva a reservar', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
    await visit(page, '/instalar');
    await expect(page.getByText('Ya tienes LÜMA en tu inicio.')).toBeVisible();
    await expect(page.getByText('Ábrela desde ahí: tus clases quedan a un toque.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ir a reservar' })).toHaveAttribute('href', '/');
    await revisarAccesibilidad(page);
  });
});

test.describe('iPhone con Safari', () => {
  test.use({ userAgent: IPHONE });

  test('cinco toques con los textos de iOS 26, «¿No te aparece…?» y copiar la liga', async ({ page, context }) => {
    test.skip(esComputadora(page), 'Los pasos son del celular');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await visit(page, '/instalar');
    await expect(page.getByText('En iPhone · 5 toques')).toBeVisible();
    await expect(page.getByRole('main').getByRole('listitem')).toContainText(['Toca los tres puntos o Compartir', 'Elige Compartir', 'Toca Ver más', 'Toca Agregar a Inicio', 'Toca Agregar']);
    await expect(page.getByText('Abrir como app web')).toHaveCount(0);
    await expect(page.getByText(FIN)).toBeVisible();
    const noAparece = page.getByRole('button', { name: '¿No te aparece «Agregar a Inicio»?' });
    await expect(noAparece).toHaveAttribute('aria-expanded', 'false');
    await noAparece.click();
    await expect(page.getByText('Está al final de la lista')).toBeVisible();
    await expect(page.getByText('¿La abriste desde otra app? Ábrela en Safari.')).toBeVisible();
    await expect(page.getByText('Instagram')).toHaveCount(0);
    await revisarAccesibilidad(page);
    // Cuarta página de la 4c, grupo 8 (`g-ins-390`, `g-ins-360`): «Ábrela desde tu inicio. Te pedirá entrar una vez.» en
    // un renglón a 390; a 360, una frase por renglón (antes «vez.» quedaba sola).
    const frases = [page.getByText('Ábrela desde tu inicio.', { exact: true }), page.getByText('Te pedirá entrar una vez.', { exact: true })];
    const renglones = async () => {
      const [a, b] = [(await frases[0].boundingBox())!, (await frases[1].boundingBox())!];
      return { iguales: Math.abs(a.y - b.y) < 1, deUno: a.height < 30 && b.height < 30 };
    };
    expect(await renglones()).toEqual({ iguales: true, deUno: true });
    await page.setViewportSize({ width: 360, height: 740 });
    expect(await renglones()).toEqual({ iguales: false, deUno: true });
    await page.setViewportSize({ width: 390, height: 844 });

    await page.getByRole('button', { name: 'Copiar la liga' }).click();
    await expect(page.getByRole('button', { name: 'Liga copiada' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^http:\/\/reservas\.localhost:\d+\/instalar$/);
  });
});

for (const { safari, ua, toques } of [
  { safari: '27', ua: IPHONE_27, toques: ['Toca las tres líneas o Compartir', 'Elige Compartir', 'Toca Ver más', 'Toca Agregar a Inicio', 'Toca Agregar'] },
  { safari: '18', ua: IPHONE_18, toques: ['Toca Compartir', 'Toca Agregar a Inicio', 'Toca Agregar'] },
]) {
  test.describe(`iPhone con Safari ${safari}`, () => {
    test.use({ userAgent: ua });

    test(`sus ${toques.length} toques`, async ({ page }) => {
      test.skip(esComputadora(page), 'Los pasos son del celular');
      await visit(page, '/instalar');
      await expect(page.getByText(`En iPhone · ${toques.length} toques`)).toBeVisible();
      await expect(page.getByRole('main').getByRole('listitem')).toContainText(toques);
      await expect(page.getByText('Abrir como app web')).toHaveCount(0);
      await revisarAccesibilidad(page);
    });
  });
}

test.describe('iPhone con Safari, si no se puede copiar', () => {
  test.use({ userAgent: IPHONE });

  test('dice la liga escrita, a 16 px del botón', async ({ page }) => {
    test.skip(esComputadora(page), 'Es del celular');
    // Sin portapapeles: fallan el moderno y el viejo (como dentro de algunas apps).
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) } });
      document.execCommand = () => false;
    });
    await visit(page, '/instalar');
    const boton = page.getByRole('button', { name: 'Copiar la liga' });
    await boton.click();
    const error = page.locator('#copiar-error');
    await expect(error).toHaveText(/^No se pudo copiar\. La liga es reservas\.localhost:\d+\/instalar$/);
    await expect(boton).toHaveAccessibleDescription(/No se pudo copiar/);
    expect(await aireDelError(error)).toEqual({ arriba: 16, abajo: null });
  });
});

test.describe('iPhone dentro de Instagram', () => {
  test.use({ userAgent: INSTAGRAM });

  test('primero ábrela en Safari, con tres pasos y copiar la liga', async ({ page }) => {
    test.skip(esComputadora(page), 'Es del celular');
    await visit(page, '/instalar');
    await expect(page.getByText('Primero ábrela en Safari')).toBeVisible();
    await expect(page.getByText('Desde aquí no se puede.')).toBeVisible();
    await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(3);
    await expect(page.getByRole('button', { name: 'Copiar la liga' })).toBeVisible();
    await revisarAccesibilidad(page);
  });
});

test('en computadora: el QR al centro, la dirección escrita e «Ir al horario»', async ({ page }) => {
  test.skip(!esComputadora(page), 'Es de computadora');
  await visit(page, '/instalar');
  await expect(page.getByRole('heading', { level: 1, name: 'Ábrela en tu celular.' })).toBeVisible();
  await expect(page.getByRole('img', { name: /^Código QR que abre reservas\.localhost:\d+\/instalar$/ })).toBeVisible();
  await expect(page.getByText(/^reservas\.localhost:\d+\/instalar$/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ir al horario' })).toHaveAttribute('href', '/');
  await sinArmazon(page);
  // Medidas del dibujo (mas-2f.css): el QR de 220 px; la tarjeta al centro de la pantalla.
  const qr = (await page.locator('[data-qr]').boundingBox())!;
  expect(Math.round(qr.width)).toBe(220);
  const tarjeta = (await page.getByRole('main').locator('section').boundingBox())!;
  expect(Math.abs(tarjeta.x + tarjeta.width / 2 - 720)).toBeLessThanOrEqual(1);
  await revisarAccesibilidad(page);
});

test.describe('con cuenta', () => {
  test.use({ storageState: ALUMNA });

  test('abre igual, sin menú; en celular se llega desde Tu cuenta, en computadora no está ahí', async ({ page }) => {
    await visit(page, '/cuenta');
    const fila = page.getByRole('link', { name: /Pon LÜMA en tu inicio/ }).filter({ visible: true });
    if (esComputadora(page)) {
      await expect(fila).toHaveCount(0);
      await visit(page, '/instalar');
    } else {
      // Con la app instalada no sale (CSS; Playwright no emula `display-mode`, así que se mira la clase).
      await expect(fila).toHaveClass(/display-mode:standalone\)\]:hidden/);
      await fila.click();
    }
    await expect(page).toHaveURL(/\/instalar$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await sinArmazon(page);
  });
});

test.describe('iPad con Safari (se anuncia como Mac)', () => {
  test.use({ userAgent: IPAD, viewport: { width: 768, height: 1024 }, isMobile: false, hasTouch: true });

  test('sus cuatro toques, no el QR de la computadora', async ({ page }, info) => {
    test.skip(info.project.name === 'alumna-computadora', 'Con una vez basta: el ancho lo fija la prueba');
    await page.addInitScript(() => Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }));
    await visit(page, '/instalar');
    await expect(page.getByText('En iPad · 4 toques')).toBeVisible();
    await expect(page.getByRole('main').getByRole('listitem')).toContainText(['Toca Compartir', 'Toca Ver más', 'Toca Agregar a Inicio', 'Toca Agregar']);
    await expect(page.locator('[data-qr]')).toHaveCount(0);
    // Solo en iPad: marca y contenido a 128 de la orilla, el contenido de 512 (`l-ipa-768`).
    const main = (await page.getByRole('main').boundingBox())!;
    expect([Math.round(main.x), Math.round(main.width)]).toEqual([128, 512]);
    expect(Math.round((await page.getByRole('banner').boundingBox())!.x)).toBe(128);
    await revisarAccesibilidad(page);
  });
});

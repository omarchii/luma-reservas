import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, aireDelError, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const INSTAGRAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 356.0.0.24.108 (iPhone16,2; iOS 26_0; es_MX)';
/** Chrome de Android (las capturas en 1280 lo piden: la computadora de las pruebas es de escritorio). */
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
const FIN = 'Ábrela desde tu inicio. Te pedirá entrar una vez.';

/** Lo que hace Chrome de Android cuando se puede instalar. Si se toca «Instalar LÜMA», deja `__instalo` en true. */
async function ofrecerInstalar(page: Page) {
  await page.evaluate(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
    e.prompt = async () => {
      (window as unknown as { __instalo: boolean }).__instalo = true;
    };
    e.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(e);
  });
}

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

  test('cuatro toques con los textos de iOS 26, «¿No te aparece…?» y copiar la liga', async ({ page, context }) => {
    test.skip(esComputadora(page), 'Los pasos son del celular');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await visit(page, '/instalar');
    await expect(page.getByText('En iPhone · 4 toques')).toBeVisible();
    await expect(page.getByText('Agregar a pantalla de inicio', { exact: true })).toBeVisible();
    await expect(page.getByText('Deja encendido «Abrir como app web»')).toBeVisible();
    await expect(page.getByText(FIN)).toBeVisible();
    const noAparece = page.getByRole('button', { name: '¿No te aparece «Agregar a pantalla de inicio»?' });
    await expect(noAparece).toHaveAttribute('aria-expanded', 'false');
    await noAparece.click();
    await expect(page.getByText('Está al final de la lista')).toBeVisible();
    await expect(page.getByText('¿La abriste desde Instagram? Ábrela en Safari.')).toBeVisible();
    await revisarAccesibilidad(page);

    await page.getByRole('button', { name: 'Copiar la liga' }).click();
    await expect(page.getByRole('button', { name: 'Liga copiada' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^http:\/\/reservas\.localhost:\d+\/instalar$/);
  });
});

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
    await expect(page.getByText('Estás viendo LÜMA dentro de otra app (Instagram, Facebook o un lector de QR). Desde aquí no se puede poner en tu inicio.')).toBeVisible();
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

// Para la comprobación visual (Step 7). Solo con CAPTURAS=1; quedan en fidelidad/alumna/ (no va a git).
// Cada caso a 390 (teléfono) y a 1280 (computadora): los de celular en 1280 son la tableta acostada o la app
// instalada en computadora (el `main` de 560 px, centrado).
test.describe('capturas', () => {
  test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
  // A tamaño real (390 px de ancho en celular), como las del dibujo.
  test.use({ deviceScaleFactor: 1 });
  test.beforeEach(async ({ page }) => {
    if (esComputadora(page)) await page.setViewportSize({ width: 1280, height: 800 });
  });

  async function foto(page: Page, nombre: string) {
    await page.mouse.move(0, 0);
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
    await page.screenshot({ path: `fidelidad/alumna/${esComputadora(page) ? 'computadora' : 'celular'}/2f-${nombre}.png`, fullPage: true });
  }

  test('computadora', async ({ page }) => {
    test.skip(!esComputadora(page), 'Es de computadora');
    await visit(page, '/instalar');
    await foto(page, 'instalar-computadora');
  });

  test.describe('Android', () => {
    test.use({ userAgent: ANDROID });
    test('Android', async ({ page }) => {
      await visit(page, '/instalar');
      await foto(page, 'instalar-android');
      await ofrecerInstalar(page);
      await expect(page.getByRole('button', { name: 'Instalar LÜMA' })).toBeVisible();
      await foto(page, 'instalar-android-boton');
      await page.getByRole('button', { name: '¿No pasa nada al tocarlo?' }).click();
      await foto(page, 'instalar-android-no-pasa');
    });

    test('ya instalada', async ({ page }) => {
      await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
      await visit(page, '/instalar');
      await expect(page.getByText('Ya tienes LÜMA en tu inicio.')).toBeVisible();
      await foto(page, 'instalar-ya');
    });
  });

  test.describe('iPhone', () => {
    test.use({ userAgent: IPHONE });
    test('iPhone', async ({ page, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await visit(page, '/instalar');
      await foto(page, 'instalar-iphone');
      await page.getByRole('button', { name: /^¿No te aparece/ }).click();
      await foto(page, 'instalar-iphone-no-aparece');
      await page.getByRole('button', { name: 'Copiar la liga' }).click();
      await expect(page.getByRole('button', { name: 'Liga copiada' })).toBeVisible();
      await foto(page, 'instalar-iphone-copiada');
    });

    test('si no se puede copiar', async ({ page }) => {
      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) } });
        document.execCommand = () => false;
      });
      await visit(page, '/instalar');
      await page.getByRole('button', { name: 'Copiar la liga' }).click();
      await expect(page.locator('#copiar-error')).toBeVisible();
      await foto(page, 'instalar-iphone-no-copia');
    });
  });

  test.describe('Instagram', () => {
    test.use({ userAgent: INSTAGRAM });
    test('Instagram', async ({ page }) => {
      await visit(page, '/instalar');
      await foto(page, 'instalar-otra-app');
    });
  });
});

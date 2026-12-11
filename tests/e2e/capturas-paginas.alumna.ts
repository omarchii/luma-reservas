import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, esComputadora, visit } from './alumna-helpers';
import { fotoFija } from './capturas-comun';
import { ANDROID, INSTAGRAM, IPHONE, IPHONE_18, IPHONE_27, abrirSeccion, ofrecerInstalar } from './paginas-comun';

// Las capturas de /instalar, de Términos y Privacidad, de «Sin conexión» y de la página que no existe (404). Solo con CAPTURAS=1; quedan en
// fidelidad/alumna/ (no va a git). Antes vivían en instalar.alumna.ts y politicas.alumna.ts; aquí entran en la red de la
// base compartida (pnpm red alumna corre los archivos capturas*), con fotoFija: sin reloj y sin animaciones.
// Cada caso a 390 (teléfono) y a 1280 (computadora): los de celular en 1280 son la tableta acostada o la app
// instalada en computadora (el `main` de 560 px, centrado).
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
// A tamaño real (390 px de ancho en celular), como las del dibujo.
test.use({ deviceScaleFactor: 1 });
test.beforeEach(async ({ page }) => {
  if (esComputadora(page)) await page.setViewportSize({ width: 1280, height: 800 });
});

async function foto(page: Page, nombre: string) {
  await page.mouse.move(0, 0);
  await fotoFija(page, `fidelidad/alumna/${esComputadora(page) ? 'computadora' : 'celular'}/2f-${nombre}.png`, { fullPage: true });
}

test.describe('instalar', () => {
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

  for (const [version, userAgent] of [
    ['27', IPHONE_27],
    ['18', IPHONE_18],
  ] as const) {
    test.describe(`iPhone ${version}`, () => {
      test.use({ userAgent });
      test(`iPhone con Safari ${version}`, async ({ page }) => {
        await visit(page, '/instalar');
        await foto(page, `instalar-iphone-${version}`);
      });
    });
  }

  test.describe('Instagram', () => {
    test.use({ userAgent: INSTAGRAM });
    test('Instagram', async ({ page }) => {
      await visit(page, '/instalar');
      await foto(page, 'instalar-otra-app');
    });
  });
});

test.describe('políticas', () => {
  test('sin cuenta', async ({ page }) => {
    if (esComputadora(page)) await page.setViewportSize({ width: 1280, height: 800 });
    await visit(page, '/cuenta/politicas');
    await foto(page, 'terminos-sin-cuenta');
    await abrirSeccion(page, 'Política de Cancelación');
    await foto(page, 'terminos-abierta');
    await visit(page, '/cuenta/politicas?ver=privacidad');
    await foto(page, 'privacidad-sin-cuenta');
  });

  test.describe('con cuenta', () => {
    test.use({ storageState: ALUMNA });
    test('con cuenta', async ({ page }) => {
      if (esComputadora(page)) await page.setViewportSize({ width: 1280, height: 800 });
      await visit(page, '/cuenta/politicas');
      await foto(page, 'terminos-con-cuenta');
      await abrirSeccion(page, 'Política de Cancelación');
      await foto(page, 'terminos-abierta-con-cuenta');
      await visit(page, '/cuenta/politicas?ver=privacidad');
      await foto(page, 'privacidad-con-cuenta');
    });
  });
});

test('sin conexión', async ({ page }) => {
  // Es HTML suelto (src/lib/alumna/offline-page.ts), sin la app: se abre directo, sin esperar a React.
  await page.goto('/sin-conexion');
  await expect(page.getByRole('button')).toBeVisible();
  await foto(page, 'sin-conexion');
});

test('la página que no existe (404)', async ({ page }) => {
  const respuesta = await page.goto('/esta-pagina-no-existe');
  expect(respuesta?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Uy, aquí no hay nada.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ir al horario' })).toBeVisible();
  // Esta página la arma el navegador (Next, con notFound()) y en desarrollo React avisa del guion de la letra del layout
  // raíz: el cuadrito rojo «1 Issue» de Next taparía la foto. En producción no sale.
  await page.addStyleTag({ content: 'nextjs-portal{display:none}' });
  await foto(page, 'no-existe');
});

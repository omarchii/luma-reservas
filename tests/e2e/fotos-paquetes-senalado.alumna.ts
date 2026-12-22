import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { ready, visit } from './alumna-helpers';
import { fotoFija } from './capturas-comun';

/*
 * Las fotos de Paquetes con uno señalado (arreglos de U4, duda 6), para ponerlas junto a la parte u del dibujo de la compra
 * (`u-paq-<ancho>`, versión 1797934498-7a96). Quedan en `fidelidad/u-paquetes/<pantalla del dibujo>-app.png` (no va a git).
 * Con la escena de Tu cuenta › Contraseña (scripts/e2e-datos-escena-acceso.ts), que trae a la Sofía Martínez del dibujo: 6 de 8,
 * «vence 30 dic»; y la que no tiene paquete. «Cobrar en línea» está apagado, como siempre en la siembra.
 *
 *   CAPTURAS=1 CAPTURAS_ESCENA_ACCESO=1 CAPTURAS_ESCENA_C15=1 pnpm fotos fotos-paquetes-senalado.alumna.ts
 *
 * No empieza con `capturas-` a propósito: la Red la tomaría como un grupo más, y ya va en su tope de 9 (red-filas.test.ts).
 */
test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_ESCENA_ACCESO || !process.env.CAPTURAS_ESCENA_C15, 'Solo con CAPTURAS=1, CAPTURAS_ESCENA_ACCESO=1 y CAPTURAS_ESCENA_C15=1');
test.setTimeout(240_000);

/** Las de `ESCENA_ACCESO` y la contraseña que les pone la siembra (escritas: importarlas cargaría la base en la prueba). */
const CON = 'sofia.martinez@prueba.mx';
const SIN = 'sofia.martinez@sin.prueba.mx';
const CLAVE = 'Reformer2026';
const ALTOS: Record<number, number> = { 360: 740, 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };

type Sesion = Awaited<ReturnType<ReturnType<Page['context']>['storageState']>>;
const esTelefono = (info: TestInfo) => info.project.name === 'alumna-telefono';

async function ventana(browser: Browser, info: TestInfo, ancho: number, storageState?: Sesion): Promise<Page> {
  const { userAgent, baseURL } = info.project.use;
  const cel = esTelefono(info);
  return browser.newPage({ viewport: { width: ancho, height: ALTOS[ancho] }, userAgent, baseURL, isMobile: cel, hasTouch: cel, deviceScaleFactor: 1, storageState });
}

async function entrar(browser: Browser, info: TestInfo, email: string): Promise<Sesion> {
  const page = await ventana(browser, info, esTelefono(info) ? 390 : 1280);
  await visit(page, '/entrar');
  await page.getByLabel('Tu correo').fill(email);
  await page.getByLabel('Tu contraseña', { exact: true }).fill(CLAVE);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/entrar'));
  await ready(page);
  const sesion = await page.context().storageState();
  await page.close();
  return sesion;
}

/** Quieta: ni la página baja ni el contorno se dibuja. */
async function asentar(page: Page) {
  let antes = -1;
  await expect
    .poll(
      async () => {
        const y = await page.evaluate(() => window.scrollY);
        const igual = y === antes;
        antes = y;
        return igual;
      },
      { intervals: [700] },
    )
    .toBe(true);
}

type Foto = { ancho: number; caso?: 'sin' | 'otro' | 'nohay'; toca?: string };
const FOTOS: Foto[] = [
  ...[360, 390, 768, 1024, 1280, 1440].map((ancho) => ({ ancho })),
  ...[360, 390, 768, 1280].map((ancho) => ({ ancho, caso: 'sin' as const })),
  ...[390, 768, 1280].map((ancho) => ({ ancho, caso: 'otro' as const })),
  ...[390, 768, 1280].map((ancho) => ({ ancho, caso: 'nohay' as const })),
  { ancho: 1280, toca: '16 clases' },
];
const CLAVES = { con: '12', sin: '12', otro: '16', nohay: 'no-existe' } as const;

test('Paquetes con uno señalado, junto al dibujo', async ({ browser }, info) => {
  const sesiones = { [CON]: await entrar(browser, info, CON), [SIN]: await entrar(browser, info, SIN) };
  for (const { ancho, caso, toca } of FOTOS.filter((f) => f.ancho < 1024 === esTelefono(info))) {
    const nombre = `u-paq-${ancho}${caso ? `-${caso}` : ''}${toca ? '-toca-otra' : ''}`;
    await test.step(nombre, async () => {
      const page = await ventana(browser, info, ancho, sesiones[caso === 'sin' ? SIN : CON]);
      await visit(page, `/comprar?paquete=${CLAVES[caso ?? 'con']}`);
      await expect(page).toHaveURL(/\/paquetes\?paquete=/);
      await expect(page.getByRole('link', { name: /^Pedir .* por WhatsApp$/ }).filter({ visible: true })).toHaveCount(caso === 'nohay' ? 0 : 1);
      if (toca) {
        await page.getByRole('radio', { name: toca }).click();
        await page.mouse.move(0, 0);
      }
      await asentar(page);
      await fotoFija(page, `fidelidad/u-paquetes/${nombre}-app.png`);
      await page.close();
    });
  }
});

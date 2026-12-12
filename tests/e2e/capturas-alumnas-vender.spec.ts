import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, sinReloj } from './capturas-comun';
import { DUENA, datosAlumnas, enAlumnas, visit } from './helpers';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_ALUMNAS, 'Solo con CAPTURAS=1 y CAPTURAS_ALUMNAS=1 (datos de Alumnas).');
test.setTimeout(300_000);
test.use({ storageState: DUENA });

const SALIDA = 'fidelidad/alumnas';
const ALTO: Record<number, number> = { 390: 844, 1024: 768, 1280: 800, 1440: 900 };
/** `mg`: la letra «Más grande» de Cuenta (como `capturas-panel.spec.ts`), a 1024: lo más apretado de la hoja en computadora. */
type Ancho = { ancho: number; mg?: true };
const anchosDe = (info: TestInfo): Ancho[] =>
  info.project.name === 'telefono' ? [{ ancho: 390 }] : info.project.name === 'computadora' ? [{ ancho: 1024 }, { ancho: 1024, mg: true }, { ancho: 1280 }, { ancho: 1440 }] : [];

async function foto(page: Page, info: TestInfo, nombre: string, hasta: (hoja: Locator) => Promise<void>) {
  const a = datosAlumnas().vender.capturas;
  for (const { ancho, mg } of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, enAlumnas({ alumna: a.id }));
    // La letra es de cada cuenta: aquí solo se cambia en la página.
    if (mg) await page.evaluate(() => document.documentElement.setAttribute('data-letra', 'mas-grande'));
    await page.getByRole('button', { name: 'Vender paquete' }).click();
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('heading', { name: `Venderle un paquete a ${a.name}` })).toBeVisible();
    await hasta(hoja);
    await page.mouse.move(0, 0); // sin el ratón encima de nada (el botón tocado saldría con su color al pasar)
    await sinReloj(page);
    await quieta(page);
    await fotoFija(page, `${SALIDA}/${ancho}${mg ? '-mas-grande' : ''}/${nombre}.png`);
  }
}
async function alPago(h: Locator) {
  await h.getByRole('radio', { name: /^12 clases/ }).click();
  await h.getByRole('button', { name: 'Seguir: cómo paga' }).click();
}
const toca = (h: Locator, f: string) => h.getByRole('group', { name: 'Cómo paga' }).getByRole('button', { name: new RegExp(`^${f}`) }).click();

test('vender un paquete', async ({ page }, info) => {
  await foto(page, info, 'vender-paquete', async () => {});
  await foto(page, info, 'vender-pago', alPago);
  await foto(page, info, 'vender-pago-una', async (h) => {
    await alPago(h);
    await toca(h, 'Efectivo');
  });
  await foto(page, info, 'vender-pago-dos', async (h) => {
    await alPago(h);
    await toca(h, 'Efectivo');
    await toca(h, 'Tarjeta');
  });
  await foto(page, info, 'vender-pago-cuadra', async (h) => {
    await alPago(h);
    await toca(h, 'Efectivo');
    await toca(h, 'Tarjeta');
    await h.getByRole('textbox', { name: 'Cuánto paga en efectivo' }).fill('1000');
  });
  await foto(page, info, 'vender-pago-cortesia', async (h) => {
    await alPago(h);
    await h.getByRole('button', { name: 'Es cortesía: no se cobra' }).click();
  });
  await foto(page, info, 'vender-error', async (h) => {
    await alPago(h);
    await toca(h, 'Efectivo');
    await page.route('**/*', (r) => (r.request().method() === 'POST' && (r.request().postData() ?? '').includes('"ventaId"') ? r.abort('internetdisconnected') : r.continue()));
    await h.getByRole('button', { name: 'Ya pagó $2,100' }).click();
    await expect(h.getByRole('alert')).toBeVisible();
    await page.unroute('**/*');
  });
});

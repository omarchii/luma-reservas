import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, sinReloj } from './capturas-comun';
import { DUENA, datosAlumnas, enAlumnas, visit } from './helpers';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_ALUMNAS, 'Solo con CAPTURAS=1 y CAPTURAS_ALUMNAS=1 (datos de Alumnas).');
test.setTimeout(300_000);
test.use({ storageState: DUENA });

const SALIDA = 'fidelidad/alumnas';
const ALTO: Record<number, number> = { 390: 844, 1024: 768, 1280: 800, 1440: 900 };
/** `mg`: la letra «Más grande» de Cuenta (como `capturas-alumnas-vender.spec.ts`), a 1024: lo más apretado de la hoja en computadora. */
type Ancho = { ancho: number; mg?: true };
// 1024 con el menú abierto: el menú nace completo (D-46) y estas capturas no lo cierran.
const anchosDe = (info: TestInfo): Ancho[] =>
  info.project.name === 'telefono' ? [{ ancho: 390 }] : info.project.name === 'computadora' ? [{ ancho: 1024 }, { ancho: 1024, mg: true }, { ancho: 1280 }, { ancho: 1440 }] : [];
// Un correo que no es de nadie: «Seguir» no dice «Ya tenemos a…».
const MARISOL = { name: 'Marisol', lastName: 'Aké', phone: '998 111 2244', email: 'marisol.captura@prueba.mx' };

/** A cada ancho: la lista, «Alumna nueva», lo que pide el estado y la foto. Ninguna toca el último botón. */
async function foto(page: Page, info: TestInfo, nombre: string, hasta: (hoja: Locator) => Promise<void>) {
  for (const { ancho, mg } of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, enAlumnas({}));
    // La letra es de cada cuenta: aquí solo se cambia en la página.
    if (mg) await page.evaluate(() => document.documentElement.setAttribute('data-letra', 'mas-grande'));
    await page.getByRole('button', { name: 'Alumna nueva' }).click();
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('heading', { name: 'Alumna nueva' })).toBeVisible();
    await hasta(hoja);
    await page.mouse.move(0, 0); // sin el ratón encima de nada
    await sinReloj(page);
    await quieta(page);
    await fotoFija(page, `${SALIDA}/${ancho}${mg ? '-mas-grande' : ''}/${nombre}.png`);
  }
}

const escribir = async (h: Locator, d = MARISOL) => {
  await h.getByLabel('Nombre').fill(d.name);
  await h.getByLabel('Apellido').fill(d.lastName);
  await h.getByLabel('Celular').fill(d.phone);
  await h.getByLabel('Correo').fill(d.email);
};
const forma = (h: Locator, nombre: string) => h.getByRole('group', { name: 'Cómo paga' }).getByRole('button', { name: new RegExp(`^${nombre}`) });
const alPaquete = async (h: Locator) => {
  await escribir(h);
  await h.getByRole('button', { name: 'Seguir: su paquete' }).click();
  await expect(h.getByRole('radio', { name: /^12 clases/ })).toHaveAttribute('aria-checked', 'true');
};
const alPago = async (h: Locator) => {
  await alPaquete(h);
  await h.getByRole('button', { name: 'Seguir: cómo paga' }).click();
  await forma(h, 'Efectivo').click();
};

test('alumna nueva · Gerencia', async ({ page }, info) => {
  const { conClases } = datosAlumnas();
  await foto(page, info, 'alta-datos', async () => {});
  await foto(page, info, 'alta-datos-llena', (h) => escribir(h));
  await foto(page, info, 'alta-existe', async (h) => {
    await escribir(h, { ...MARISOL, email: conClases.email });
    await h.getByRole('button', { name: 'Seguir: su paquete' }).click();
    await h.getByRole('alert').waitFor();
  });
  await foto(page, info, 'alta-paquete', alPaquete);
  await foto(page, info, 'alta-pago', alPago);
  await foto(page, info, 'alta-pago-dos', async (h) => {
    await alPago(h);
    // Para repartir, antes «Diferentes formas de pago» (crítica 1, 2026-12-15).
    await h.getByRole('button', { name: 'Diferentes formas de pago' }).click();
    await forma(h, 'Tarjeta').click();
  });
  await foto(page, info, 'alta-pago-cortesia', async (h) => {
    await alPago(h);
    await h.getByRole('button', { name: 'Es cortesía', exact: true }).click();
  });
});

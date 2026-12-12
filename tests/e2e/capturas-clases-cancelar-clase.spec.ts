import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, ratonAfuera, sinReloj } from './capturas-comun';
import { DUENA, datosClases, enClases, visit } from './helpers';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_CLASES, 'Solo con CAPTURAS=1 y CAPTURAS_CLASES=1 (datos de Clases).');
test.setTimeout(240_000);

const SALIDA = 'fidelidad/clases';
const ALTO: Record<number, number> = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390, 768] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);

/** Cada ancho: la página, lo que abre la hoja y la foto. */
async function fotoCon(page: Page, info: TestInfo, ruta: string, nombre: string, abrir: () => Promise<void>) {
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, ruta);
    await abrir();
    await sinReloj(page);
    await quieta(page);
    await ratonAfuera(page);
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, { fullPage: true });
  }
}

test.use({ storageState: DUENA });

// No cancela nada: solo abre la hoja.
test('cancelar una clase', async ({ page, context }, info) => {
  const { cancelar: c, coach: vacia } = datosClases().cambios;
  const hoja = page.getByRole('dialog', { name: '¿Cancelar esta clase?' });
  const abrir = async () => {
    await page.getByRole('button', { name: 'Más opciones de la clase' }).click();
    // Computadora: el menú chico; celular: la hoja «La clase de las …» con botones (B5).
    await page
      .getByRole('menuitem', { name: 'Cancelar la clase' })
      .or(page.getByRole('dialog', { name: /^La clase de las? / }).getByRole('button', { name: 'Cancelar la clase' }))
      .click();
    await expect(hoja).toBeVisible();
  };
  const escribir = async () => {
    await hoja.getByRole('button', { name: 'Escribirles un mensaje' }).click();
    await hoja.getByRole('textbox', { name: 'Qué les decimos' }).fill('Andrea no puede dar la clase. Una disculpa.');
  };
  const ruta = enClases({ dia: c.dia, clase: c.id });
  await fotoCon(page, info, ruta, 'cancelar-clase', abrir);
  await fotoCon(page, info, ruta, 'cancelar-clase-mensaje', async () => {
    await abrir();
    await escribir();
  });
  await fotoCon(page, info, ruta, 'cancelar-clase-error', async () => {
    await abrir();
    await escribir();
    await context.setOffline(true);
    try {
      await hoja.getByRole('button', { name: 'Sí, cancelar la clase' }).click();
      await expect(hoja.getByRole('alert')).toBeVisible();
    } finally {
      await context.setOffline(false);
    }
  });
  await fotoCon(page, info, enClases({ dia: vacia.dia, clase: vacia.id }), 'cancelar-clase-sin-alumnas', abrir);
});

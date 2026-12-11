import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, ratonAfuera, sinReloj } from './capturas-comun';
import { DUENA, datosClases, enClases, visit, yaEntro } from './helpers';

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
    await yaEntro(page);
    await sinReloj(page);
    await quieta(page);
    await ratonAfuera(page);
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, { fullPage: true });
  }
}

test.use({ storageState: DUENA });

// No guarda nada: sin internet la acción no llega, y volver a abrir se mira sobre `cerradoTodo`, que sigue cerrado para B3.
// «La de las … ya empezó: se queda.» no se captura: pide un día de hoy con una clase empezada y los datos no lo traen a toda hora
// (lo cubre `hoja-cerrar-dia.test.tsx`).
test('cerrar un día y volver a abrirlo', async ({ page, context }, info) => {
  const d = datosClases();
  const hoja = page.getByRole('dialog', { name: /^¿(Cerrar|Volver a abrir) / });
  const dia = page.locator('[data-vista="dia"]');
  const cerrar = async () => {
    await dia.getByRole('button', { name: 'Cerrar este día' }).click();
    await expect(hoja.getByRole('button', { name: 'Sí, cerrar el día' })).toBeVisible();
  };
  const reabrir = async () => {
    await dia.getByRole('button', { name: 'Volver a abrir el día' }).click();
    await expect(hoja).toBeVisible();
  };
  const sinRed = async (boton: string) => {
    await context.setOffline(true);
    try {
      await hoja.getByRole('button', { name: boton }).click();
      await expect(hoja.getByRole('alert')).toBeVisible();
    } finally {
      await context.setOffline(false);
    }
  };
  const abierto = enClases({ dia: d.cerrar.dia });
  const cerrado = enClases({ dia: d.cerradoTodo.dia });
  await fotoCon(page, info, abierto, 'cerrar', cerrar);
  await fotoCon(page, info, abierto, 'cerrar-tarde', async () => {
    await cerrar();
    await hoja.getByRole('radio', { name: 'La tarde' }).click();
  });
  await fotoCon(page, info, abierto, 'cerrar-error', async () => {
    await cerrar();
    await sinRed('Sí, cerrar el día');
  });
  await fotoCon(page, info, cerrado, 'reabrir', reabrir);
  await fotoCon(page, info, cerrado, 'reabrir-error', async () => {
    await reabrir();
    await sinRed('Sí, volver a abrir el día');
  });
});

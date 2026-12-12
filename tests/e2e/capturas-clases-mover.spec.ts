import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, ratonAfuera, sinReloj } from './capturas-comun';
import { CLASES_E2E, DUENA, datosClases, enClases, visit } from './helpers';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_CLASES, 'Solo con CAPTURAS=1 y CAPTURAS_CLASES=1 (datos de Clases).');
test.setTimeout(240_000);

const SALIDA = 'fidelidad/clases';
const ALTO: Record<number, number> = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390, 768] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);

/**
 * Cada ancho: la página, lo que abre la hoja y la foto. `aLaVista`: a 390, solo la pantalla (390 × 844, sin `fullPage`),
 * para medir el tope de 85 % de la hoja (D-64; bloque 8, vuelta 3).
 */
async function fotoCon(page: Page, info: TestInfo, ruta: string, nombre: string, abrir: () => Promise<void>, { aLaVista = false } = {}) {
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, ruta);
    await abrir();
    await sinReloj(page);
    await quieta(page);
    await ratonAfuera(page);
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, { fullPage: !(aLaVista && ancho === 390) });
  }
}

test.use({ storageState: DUENA });

// No guarda nada: solo abre las hojas.
test('mover una clase y cambiar de coach', async ({ page, context }, info) => {
  const { cambios, reservar } = datosClases();
  const menu = (opcion: 'Mover la clase' | 'Cambiar de coach') => async () => {
    await page.getByRole('button', { name: 'Más opciones de la clase' }).click();
    // Computadora: el menú chico; celular: la hoja «La clase de las …» con botones (B5).
    await page
      .getByRole('menuitem', { name: opcion })
      .or(page.getByRole('dialog', { name: /^La clase de las? / }).getByRole('button', { name: opcion }))
      .click();
    const h = page.getByRole('dialog', { name: opcion === 'Mover la clase' ? 'Mover la clase' : '¿Quién da la clase?' });
    await expect(h).toBeVisible();
    await expect(h.getByRole('status')).toHaveCount(0);
  };
  const elegir = (opcion: 'Mover la clase' | 'Cambiar de coach', radio: string | RegExp) => async () => {
    await menu(opcion)();
    await page.getByRole('radio', typeof radio === 'string' ? { name: radio, exact: true } : { name: radio }).click();
  };
  const mover = enClases({ dia: cambios.dia, clase: cambios.mover.id });
  const coach = enClases({ dia: cambios.dia, clase: cambios.coach.id });
  // Con sus alumnas, como el dibujo (p11 y p12).
  const llena = enClases({ dia: reservar.dia, clase: reservar.llena.id });
  const yuridia = new RegExp(`^${CLASES_E2E.coachNueva}, `);
  await fotoCon(page, info, mover, 'mover', menu('Mover la clase'), { aLaVista: true });
  await fotoCon(page, info, llena, 'mover-elegida', elegir('Mover la clase', '5:00 PM'));
  await fotoCon(page, info, mover, 'mover-error', async () => {
    await elegir('Mover la clase', '12:00 PM')();
    await context.setOffline(true);
    try {
      await page.getByRole('button', { name: 'Mover a las 12:00 PM' }).click();
      await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible();
    } finally {
      await context.setOffline(false);
    }
  });
  await fotoCon(page, info, coach, 'coach', menu('Cambiar de coach'), { aLaVista: true });
  await fotoCon(page, info, llena, 'coach-elegida', elegir('Cambiar de coach', yuridia));
});

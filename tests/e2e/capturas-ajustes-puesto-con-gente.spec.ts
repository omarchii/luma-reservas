import { expect, test } from '@playwright/test';
import { fotoFija, quieta, sinReloj } from './capturas-comun';
import { DUENA, visit } from './helpers';
import { crearPuestoConPantalla, invitar, paginaDe } from './puestos-comun';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_AJUSTES, 'Solo con CAPTURAS=1 y CAPTURAS_AJUSTES=1: deja «Redes» con Sofi.');
test.setTimeout(300_000);

const SALIDA = 'fidelidad/ajustes';
const ALTO: Record<number, number> = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };

test.use({ storageState: DUENA });

// Aparte de las de Agregar persona, que necesitan tres puestos: este se queda (Sofi lo tiene). Corre sola, en su propia vuelta.
test('quitar un puesto que alguien tiene', async ({ page }, info) => {
  test.skip(info.project.name !== 'computadora', 'Una sola vuelta, con los cinco anchos: Sofi se queda en «Redes».');
  const redes = await crearPuestoConPantalla(page, 'Redes', ['Ver los datos del estudio', 'Editar el equipo', 'Editar la galería'].map((permiso) => ({ grupo: 'Tu página', permiso })));
  await invitar(page, redes, 'Sofi', 'sofi.redes@prueba.mx');
  for (const ancho of [390, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, paginaDe(redes));
    await page.getByRole('button', { name: 'Quitar este puesto' }).click();
    await expect(page.getByRole('dialog', { name: 'Redes todavía tiene a 1 persona' })).toBeVisible();
    await sinReloj(page);
    await quieta(page);
    await fotoFija(page, `${SALIDA}/${ancho}/puesto-quitar-gente.png`, { fullPage: true });
  }
});

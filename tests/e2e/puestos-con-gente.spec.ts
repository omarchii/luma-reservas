import { expect, test } from '@playwright/test';
import { DUENA, revisarAccesibilidad, visit } from './helpers';
import { crearPuestoConPantalla, invitar, paginaDe, quitarPuestoConPantalla, sacarDeSuPuesto, unico } from './puestos-comun';

// La página del puesto con gente (B3; spec, «Quitar, si alguien lo tiene» y «Dos personas a la vez»). Escribe: solo en
// computadora, y al final cada prueba pasa a su gente a Coach y quita su puesto.
test.use({ storageState: DUENA });

test('quitar un puesto que alguien tiene: «Ver a …» lleva a «Personas» con el filtro; con varias, «Ver a quiénes»', async ({ page }, info) => {
  test.skip(info.project.name !== 'computadora', 'Escribe en la base: solo en computadora.');
  const puesto = unico('Redes', info);
  const clave = await crearPuestoConPantalla(page, puesto, [{ grupo: 'Tu página', permiso: 'Editar el equipo' }]);
  const sofi = await invitar(page, clave, 'Sofi', `sofi-${Date.now()}@prueba.mx`);

  await visit(page, paginaDe(clave));
  await page.getByRole('button', { name: 'Quitar este puesto' }).click();
  const hoja = page.getByRole('dialog', { name: `${puesto} todavía tiene a 1 persona` });
  await expect(hoja.getByText('Pasa a Sofi a otro puesto y luego lo quitas.')).toBeVisible();
  await revisarAccesibilidad(page);
  await hoja.getByRole('button', { name: 'Ver a Sofi' }).click();
  await expect(page).toHaveURL(new RegExp(`/panel/usuarios\\?puesto=${clave}$`));

  const ana = await invitar(page, clave, 'Ana', `ana-${Date.now()}@prueba.mx`);
  await visit(page, paginaDe(clave));
  await page.getByRole('button', { name: 'Quitar este puesto' }).click();
  const varias = page.getByRole('dialog', { name: `${puesto} todavía tiene a 2 personas` });
  await expect(varias.getByText('Pásalas a otro puesto y luego lo quitas.')).toBeVisible();
  await varias.getByRole('button', { name: 'Ver a quiénes' }).click();
  await expect(page).toHaveURL(new RegExp(`/panel/usuarios\\?puesto=${clave}$`));

  await sacarDeSuPuesto(page, sofi, 'Sofi');
  await sacarDeSuPuesto(page, ana, 'Ana');
  await quitarPuestoConPantalla(page, clave);
});

test('«Sí, quitarlo» cuando alguien entró mientras tanto: la hoja cambia y el puesto se queda', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'computadora', 'Escribe en la base: solo en computadora.');
  const puesto = unico('Pilates', info);
  const clave = await crearPuestoConPantalla(page, puesto, [{ grupo: 'Alumnas', permiso: 'Ver a las alumnas' }]);
  await visit(page, paginaDe(clave));
  await page.getByRole('button', { name: 'Quitar este puesto' }).click();
  const pregunta = page.getByRole('dialog', { name: `¿Quitar el puesto de ${puesto}?` });
  await expect(pregunta).toBeVisible();

  const otra = await context.newPage();
  const ana = await invitar(otra, clave, 'Ana', `ana-${Date.now()}@prueba.mx`);
  await otra.close();

  await pregunta.getByRole('button', { name: 'Sí, quitarlo' }).click();
  const conGente = page.getByRole('dialog', { name: `${puesto} todavía tiene a 1 persona` });
  await expect(conGente.getByText('Pasa a Ana a otro puesto y luego lo quitas.')).toBeVisible();
  // Con gente la hoja solo enseña: sale con la ✕ (se llama «Cerrar») y abajo ya no hay «Cerrar» (D-67).
  await expect(conGente.getByRole('button', { name: 'Cerrar', exact: true })).toHaveCount(1);
  await conGente.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await expect(conGente).toBeHidden();
  await visit(page, paginaDe(clave));
  await expect(page.getByRole('heading', { level: 1, name: puesto })).toBeVisible();

  await sacarDeSuPuesto(page, ana, 'Ana');
  await quitarPuestoConPantalla(page, clave);
});

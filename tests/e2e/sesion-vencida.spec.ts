import { expect, test, type Page } from '@playwright/test';
import { DUENA, datosClases, enClases, visit } from './helpers';

// La sesión que se venció con una hoja abierta (falla que halló la tarea 15 del Inicio): sin la cookie de sesión, el proxy
// contestaba la acción con un 307 a Entrar que Next no trata como redirección, y la hoja decía «Revisa tu internet» para
// siempre. Ahora la acción corre, no halla sesión y lleva a Entrar con `volver` a la página donde estaba. Solo en
// computadora: no cambia nada (la acción no corre sin sesión) y el ancho no importa. La sesión se quita solo en este
// navegador: en el servidor sigue viva para las demás pruebas.
// Queda un cuadro (2 a 30 ms aquí) de «Revisa tu internet» antes de cambiar de página: la hoja toma la redirección de Next
// por un fallo de red. Quitarlo cambia lo que se ve y espera la decisión del usuario (HOJA-DE-RUTA, «Listas, esperando lote»).
test.use({ storageState: DUENA });
test.beforeEach(({}, info) => test.skip(info.project.name !== 'computadora', 'El ancho no importa: solo en computadora.'));

const hoja = (page: Page) => page.getByRole('dialog', { name: '¿Cancelar esta clase?' });

test('con la sesión vencida, tocar el botón de una hoja lleva a Entrar y recuerda a dónde volver', async ({ page, context }) => {
  // La de las 7:00 PM del día `cambios`: ninguna prueba la cancela (clases-cancelar-clase cancela la de las 8:00 AM).
  const c = datosClases().cambios.coach;
  await visit(page, enClases({ dia: c.dia, clase: c.id }));
  await page.getByRole('button', { name: 'Más opciones de la clase' }).click();
  await page.getByRole('menuitem', { name: 'Cancelar la clase' }).click();
  await expect(hoja(page)).toBeVisible();

  await context.clearCookies({ name: 'better-auth.session_token' });
  await hoja(page).getByRole('button', { name: 'Sí, cancelar la clase' }).click();

  // Con el día y la clase: al volver a entrar regresa a la misma hoja de Clases.
  await page.waitForURL((url) => url.pathname === '/entrar' && url.searchParams.get('volver') === enClases({ dia: c.dia, clase: c.id }));
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
});

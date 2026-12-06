import { expect, test, type Page } from '@playwright/test';
import { ANCHOS, ESPERA_CEL, ESPERA_COMPU, OFERTA_CEL, OFERTA_COMPU, casos, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

// La lista de espera del 2e-espera (tarea 13). Elena es la de la lista; Olga, la de sus lugares liberados (sus ofertas
// salen al abrir la app y taparían a las demás). Los datos los prepara scripts/e2e-prepare.ts; cada acción que cambia la
// base usa su propia clase (`casos`), y las dos describe van en serie y en el orden en que gastan sus datos.
//
// La revisión de accesibilidad va solo sobre la pieza nueva (la hoja, la columna o la ventana): el horario de atrás trae
// clases llenas, y la hora y el coach de la clase llena (45-50 % de opacidad) los marca axe por contraste. Eso lo decide el
// diseño (pendiente de Fable); aquí no se esconde, solo no se mezcla con la pantalla nueva.

const OTRO = 'Su cuenta es del otro ancho';
/** La lista: la hoja en celular, la columna derecha en computadora. */
const lista = (page: Page) => (esComputadora(page) ? page.getByRole('complementary', { name: 'Lista de espera' }) : page.getByRole('dialog'));
const SELECTOR_LISTA = (page: Page) => (esComputadora(page) ? '[aria-label="Lista de espera"]' : '[role="dialog"]');
const ventana = (page: Page) => page.getByRole('dialog', { name: /Se liberó tu/ });
/** El «Verlo» del renglón de arriba del horario (su nombre dice cuál lugar). */
const verlo = (page: Page) => page.getByRole('link', { name: /^Verlo:/ }).filter({ visible: true });

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`La lista de espera (${ancho})`, () => {
    test.describe.configure({ mode: 'serial' });
    test.use({ storageState: ancho === 'cel' ? ESPERA_CEL : ESPERA_COMPU });

    test('una clase llena: anotarse no cuesta y dice «Ya estás en la lista.»; salir no pregunta', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, `/clase/${casos(ancho).llena}`);
      await expect(lista(page).getByRole('heading', { name: 'Esta clase está llena.' })).toBeVisible();
      await expect(lista(page).getByText('Te avisamos si alguien cancela')).toBeVisible();
      await expect(lista(page).getByText('Anotarte no usa clases.')).toBeVisible();
      await revisarAccesibilidad(page, SELECTOR_LISTA(page));
      await lista(page).getByRole('button', { name: 'Anotarme en la lista de espera' }).click();
      await expect(page).toHaveURL(/anotada=1/);
      await expect(lista(page).getByRole('heading', { name: 'Ya estás en la lista.' })).toBeVisible();
      await revisarAccesibilidad(page, SELECTOR_LISTA(page));
      await lista(page).getByRole('button', { name: 'Salir de la lista' }).click();
      await expect(lista(page).getByRole('heading', { name: 'Esta clase está llena.' })).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`/clase/${casos(ancho).llena}$`));
    });

    test('ya anotada: «Sigues en la lista.»; en computadora el horario la marca', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, `/clase/${casos(ancho).anotada}`);
      await expect(lista(page).getByRole('heading', { name: 'Sigues en la lista.' })).toBeVisible();
      await expect(lista(page).getByText('Aún no hay lugar.')).toBeVisible();
      // En celular la hoja es modal y lo de fuera queda oculto para el lector de pantalla: la marca se mira en computadora.
      if (esComputadora(page)) await expect(page.getByRole('link', { name: /estás en la lista de espera$/ }).filter({ visible: true }).first()).toBeVisible();
      await revisarAccesibilidad(page, SELECTOR_LISTA(page));
    });

    test('desde el aviso para todas con la clase otra vez llena: «Ese lugar ya lo tomaron.»', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, `/clase/${casos(ancho).anotada}?aviso=lugar`);
      await expect(lista(page).getByRole('heading', { name: 'Ese lugar ya lo tomaron.' })).toBeVisible();
      await expect(lista(page).getByText('quien lo reserve primero')).toBeVisible();
    });

    test('se acabó el tiempo: un solo texto y «Anotarme otra vez»', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, `/clase/${casos(ancho).tiempo}`);
      await expect(lista(page).getByRole('heading', { name: 'Se acabó el tiempo.' })).toBeVisible();
      await expect(lista(page).getByText('No se usó ninguna clase de tu paquete.')).toBeVisible();
      await revisarAccesibilidad(page, SELECTOR_LISTA(page));
      await lista(page).getByRole('button', { name: 'Anotarme otra vez' }).click();
      await expect(lista(page).getByRole('heading', { name: 'Ya estás en la lista.' })).toBeVisible();
    });

    test('anotada en una clase con lugar libre: abre Elegir lugar y reserva', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, `/clase/${casos(ancho).libre}`);
      const p = esComputadora(page) ? page.getByRole('complementary', { name: 'Tu reserva' }) : page.getByRole('dialog');
      await p.getByRole('button', { name: /^Reservar el lugar \d+$/ }).click();
      await expect(page).toHaveURL(/\/hecha$/);
    });

    // Va al final: «Salir» saca una fila (Elena queda en la de «anotada» y en la de «tiempo»).
    test('Mis clases: sus filas están en «Lista de espera» y «Salir» la saca', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, '/mis-clases');
      await expect(page.getByRole('heading', { name: 'Lista de espera' }).filter({ visible: true })).toBeVisible();
      const salir = page.getByRole('button', { name: /^Salir de la lista de espera/ }).filter({ visible: true });
      const antes = await salir.count();
      expect(antes).toBeGreaterThanOrEqual(2);
      await salir.first().click();
      await expect(salir).toHaveCount(antes - 1);
    });
  });

  test.describe(`Se liberó tu lugar (${ancho})`, () => {
    test.describe.configure({ mode: 'serial' });
    test.use({ storageState: ancho === 'cel' ? OFERTA_CEL : OFERTA_COMPU });

    test('Mis clases: la oferta va arriba de todo, sin la ventana encima', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, '/mis-clases');
      await expect(page.getByRole('heading', { name: /^Se liberó tu lugar/ }).filter({ visible: true })).toHaveCount(2);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^Tomar mi lugar/ }).filter({ visible: true })).toHaveCount(2);
      await expect(page.getByRole('button', { name: /^No lo quiero/ }).filter({ visible: true })).toHaveCount(2);
    });

    test('sale al abrir la app, con «1 de 2»; la ✕ deja el renglón arriba del horario', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, '/');
      await expect(ventana(page).getByText('Lista de espera · 1 de 2')).toBeVisible();
      await expect(ventana(page).getByRole('timer').first()).toBeAttached();
      await revisarAccesibilidad(page, '[role="dialog"]');
      await ventana(page).getByRole('button', { name: 'Cerrar y decidir después' }).click();
      // Sale la segunda, ya sin «1 de 2»; se cierra también.
      await expect(ventana(page).getByText('Lista de espera', { exact: true })).toBeVisible();
      await ventana(page).getByRole('button', { name: 'Cerrar y decidir después' }).click();
      await expect(ventana(page)).toHaveCount(0);
      await expect(verlo(page)).toHaveCount(2);
    });

    test('en «cambiar de clase» no hay lista de espera ni el renglón «Verlo» (aunque lo haya cerrado)', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      const { cambiar, llena, llenaDia } = casos(ancho);
      // Cierra las dos ventanas: en el horario de inicio quedan sus renglones con «Verlo».
      await visit(page, '/');
      for (let i = 0; i < 2; i++) await ventana(page).getByRole('button', { name: 'Cerrar y decidir después' }).click();
      await expect(verlo(page)).toHaveCount(2);
      // En Cambiar, el día de la clase llena de Elena: la clase llena no se toca ni dice «Lista de espera».
      await visit(page, `/mis-clases/cambiar/${cambiar}?dia=${llenaDia}`);
      const main = page.getByRole('main');
      await expect(main.locator(`a[href^="/mis-clases/cambiar/${cambiar}/"]`).filter({ visible: true }).first()).toBeVisible();
      await expect(main.locator(`a[href*="${llena}"]`)).toHaveCount(0);
      await expect(main.getByText('Lista de espera')).toHaveCount(0);
      await expect(verlo(page)).toHaveCount(0);
      await expect(ventana(page)).toHaveCount(0);
    });

    test('«No lo quiero» en la clase la saca de la lista y regresa al horario', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, `/clase/${casos(ancho).noLoQuiero}`);
      await ventana(page).getByRole('button', { name: 'No lo quiero' }).click();
      await expect(page).not.toHaveURL(/\/clase\//);
      // Queda una sola oferta: el aviso del layout la enseña, ya sin «1 de 2».
      await expect(ventana(page).getByText('Lista de espera', { exact: true })).toBeVisible();
    });

    test('la ✕ en la clase se recuerda: al llegar al horario no vuelve a salir', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, `/clase/${casos(ancho).oferta}`);
      await ventana(page).getByRole('button', { name: 'Cerrar y decidir después' }).click();
      await expect(page).not.toHaveURL(/\/clase\//);
      await expect(ventana(page)).toHaveCount(0);
      await expect(verlo(page)).toHaveCount(1);
    });

    test('«Tomar mi lugar» lleva a la reserva hecha', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, `/clase/${casos(ancho).oferta}`);
      await ventana(page).getByRole('button', { name: 'Tomar mi lugar' }).click();
      await expect(page).toHaveURL(/\/hecha$/);
    });
  });
}

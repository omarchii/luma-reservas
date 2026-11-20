import { expect, test, type Browser, type Page } from '@playwright/test';
import { COACH, DUENA, VERTICAL, uploadPhoto, visit } from './helpers';

// Proyecto "solicitudes" (playwright.config.ts): corre al final, después de computadora y teléfono,
// porque estos avisos llegan a la dueña y a la coach de prueba, y avisos.spec.ts revisa que la
// pantalla de Avisos de la dueña esté vacía en los dos tamaños.
// Las pruebas siguen una historia (proponer, aprobar, rechazar, retirar): se corren en orden.
test.describe.configure({ mode: 'serial' });

let coach: Page;
let duena: Page;

async function open(browser: Browser, storageState: string) {
  const context = await browser.newContext({ storageState, baseURL: test.info().project.use.baseURL, locale: 'es-MX' });
  return context.newPage();
}

const bell = (p: Page, name: string) => p.getByRole('link', { name }).locator('visible=true');

/** Deja los avisos de esa persona en cero, así la historia no depende de lo que hicieron otras pruebas. */
async function markAllRead(p: Page) {
  await visit(p, '/panel/avisos');
  const button = p.getByRole('button', { name: 'Marcar todo como leído' });
  if (await button.isVisible()) {
    await button.click();
    await expect(bell(p, 'Avisos, ninguno nuevo')).toBeVisible();
  }
}

test.beforeAll(async ({ browser }) => {
  coach = await open(browser, COACH);
  duena = await open(browser, DUENA);
  await markAllRead(coach);
  await markAllRead(duena);
});

test.afterAll(async () => {
  await coach?.context().close();
  await duena?.context().close();
});

test('la coach propone un cambio y lo corrige; a la dueña le llega el aviso', async () => {
  await visit(coach, '/panel/mi-perfil');
  await coach.getByLabel('Bio', { exact: true }).fill('Bio de prueba desde el navegador.');
  await coach.getByRole('button', { name: 'Enviar para revisión' }).click();
  await expect(coach.getByText('Listo. Una dueña revisará tus cambios.')).toBeVisible();
  await expect(coach.getByText('En revisión')).toBeVisible();
  await expect(coach.getByText('Pediste cambiar la bio', { exact: false })).toBeVisible();

  // Corrige la solicitud: ahora también la certificación.
  await coach.getByLabel('Certificación', { exact: true }).fill('Stott Pilates Reformer');
  await coach.getByRole('button', { name: 'Guardar corrección' }).click();
  await expect(coach.getByText('Listo, corregiste tu solicitud. Una dueña la revisará.')).toBeVisible();
  await expect(coach.getByText('Pediste cambiar la bio y la certificación', { exact: false })).toBeVisible();

  // Corregir cierra el aviso anterior: la dueña ve uno solo, y el número en Equipo.
  await visit(duena, '/panel');
  await expect(bell(duena, 'Avisos, 1 sin leer')).toBeVisible();
  await expect(duena.getByRole('navigation', { name: 'Menú principal' }).getByRole('link', { name: /^Equipo.*1 por revisar$/ })).toBeVisible();
});

test('la dueña abre el aviso, ajusta el texto y aprueba; la coach ve la respuesta', async () => {
  await bell(duena, 'Avisos, 1 sin leer').click();
  await duena.getByRole('button', { name: /Gaby corrigió su solicitud: ahora pide cambiar la bio y la certificación/ }).click();
  // El aviso redirige desde una acción del servidor, que arma ahí mismo la página de la solicitud. Ninguna
  // prueba anterior la abre: el servidor de desarrollo la compila en esa primera vez (de 4 a 8 s), más que
  // los 5 s de espera normales.
  await expect(duena).toHaveURL(/\/panel\/equipo\/solicitudes\/[0-9a-f-]{36}$/, { timeout: 30_000 });
  await expect(duena.getByRole('heading', { name: 'Gaby pidió cambiar la bio y la certificación', level: 1 })).toBeVisible();

  const bio = duena.getByRole('region', { name: 'Bio' }).getByLabel('Puedes ajustar el texto antes de aprobar');
  await expect(bio).toHaveValue('Bio de prueba desde el navegador.');
  await bio.fill('Bio ajustada por la dueña.');
  await duena.getByRole('button', { name: 'Aprobar' }).click();
  await expect(duena.getByText('Aprobado. El cambio de Gaby se verá en tu página cuando publiques.')).toBeVisible();
  await expect(duena).toHaveURL(/\/panel\/equipo$/);
  await expect(duena.getByText('No hay solicitudes.', { exact: false })).toBeVisible();
  await expect(bell(duena, 'Avisos, ninguno nuevo')).toBeVisible();
  await expect(duena.getByRole('navigation', { name: 'Menú principal' }).getByRole('link', { name: 'Equipo', exact: true })).toBeVisible();

  // La respuesta le llega como aviso a la coach (sus avisos anteriores se marcaron como leídos al empezar).
  await visit(coach, '/panel/avisos');
  await expect(bell(coach, 'Avisos, 1 sin leer')).toBeVisible();
  await expect(coach.getByText('Aprobaron tu cambio de la bio y la certificación. Se verá en la página cuando se publique.')).toBeVisible();
  await visit(coach, '/panel/mi-perfil');
  await expect(coach.getByText('Aprobaron tu cambio de la bio y la certificación', { exact: false })).toBeVisible();
  const now = coach.getByRole('region', { name: 'Al publicarse' });
  await expect(coach.getByRole('region', { name: 'Hoy en tu página' })).toBeVisible();
  await expect(now).toContainText('Bio ajustada por la dueña.');
  await expect(now).toContainText('Stott Pilates Reformer');
});

test('la dueña rechaza una foto con un motivo y la coach lo ve', async () => {
  await visit(coach, '/panel/mi-perfil');
  await uploadPhoto(coach, VERTICAL);
  await expect(coach.getByText('Listo, la foto se subió.')).toBeVisible();
  await coach.getByRole('button', { name: 'Enviar para revisión' }).click();
  await expect(coach.getByText('Pediste cambiar la foto', { exact: false })).toBeVisible();

  await visit(duena, '/panel/equipo');
  await duena.getByRole('link', { name: 'Gaby pidió cambiar la foto' }).click();
  await expect(duena.getByRole('img', { name: 'Foto actual de Gaby' })).toBeVisible();
  await expect(duena.getByRole('img', { name: 'Foto nueva que mandó Gaby' })).toBeVisible();
  await duena.getByRole('button', { name: 'Rechazar', exact: true }).click();
  const reason = duena.getByLabel('¿Por qué no? (opcional)');
  await expect(reason).toBeFocused();
  await reason.fill('La foto salió muy oscura, manda otra con más luz.');
  await duena.getByRole('button', { name: 'Rechazar solicitud' }).click();
  await expect(duena.getByText('Listo. Gaby verá que no se aprobó y el motivo.')).toBeVisible();
  await expect(duena).toHaveURL(/\/panel\/equipo$/);

  await visit(coach, '/panel/avisos');
  await expect(coach.getByText('Ximena te pidió un ajuste a tu cambio de la foto. Entra para leerlo.')).toBeVisible();
  await visit(coach, '/panel/mi-perfil');
  await expect(coach.getByText('No se aprobó tu cambio de la foto', { exact: false })).toBeVisible();
  await expect(coach.getByText('Motivo: La foto salió muy oscura, manda otra con más luz.')).toBeVisible();
});

test('la coach manda otra vez y retira su solicitud', async () => {
  // Después de un rechazo, el formulario parte de lo que mandó: puede enviarlo de nuevo tal cual.
  await visit(coach, '/panel/mi-perfil');
  await coach.getByRole('button', { name: 'Enviar para revisión' }).click();
  await expect(coach.getByText('En revisión')).toBeVisible();

  await visit(duena, '/panel');
  await expect(bell(duena, 'Avisos, 1 sin leer')).toBeVisible();

  await coach.getByRole('button', { name: 'Retirar solicitud' }).click();
  await expect(coach.getByText('Retiraste tu solicitud. Tu perfil sigue igual. Lo que escribiste sigue abajo mientras no salgas de esta página.')).toBeVisible();
  await expect(coach.getByText('En revisión')).toHaveCount(0);
  await expect(coach.getByRole('heading', { name: 'Mi perfil', level: 1 })).toBeFocused();

  // Retirar cierra el aviso de la dueña y quita la solicitud de Equipo.
  await visit(duena, '/panel/equipo');
  await expect(bell(duena, 'Avisos, ninguno nuevo')).toBeVisible();
  await expect(duena.getByText('No hay solicitudes.', { exact: false })).toBeVisible();
});

test('al cambiar la ficha de la coach se avisa que se retira su solicitud', async () => {
  // Lo retirado no se vuelve a ofrecer al recargar: el formulario parte de su perfil de ahora.
  await visit(coach, '/panel/mi-perfil');
  await expect(coach.getByRole('button', { name: 'Enviar para revisión' })).toBeDisabled();
  await coach.getByLabel('Bio', { exact: true }).fill('Otra bio para revisar.');
  await coach.getByRole('button', { name: 'Enviar para revisión' }).click();
  await expect(coach.getByText('En revisión')).toBeVisible();

  await visit(duena, '/panel/usuarios');
  await duena.getByRole('link', { name: /Coach Prueba/ }).click();
  const ficha = duena.getByLabel('¿Cuál es su ficha en el equipo?');
  const warning = duena.getByText('Si cambias su ficha, se retira la solicitud que tiene en revisión.');
  await expect(ficha.locator('option:checked')).toHaveText('Gaby');
  await expect(warning).toHaveCount(0);
  await ficha.selectOption({ label: 'Todavía no tiene ficha' });
  await expect(warning).toBeVisible();
  await duena.getByRole('button', { name: 'Guardar ficha' }).click();
  await expect(duena.getByText('Guardado. Se retiró la solicitud que tenía en revisión.')).toBeVisible();
  await expect(warning).toHaveCount(0);

  await visit(coach, '/panel/avisos');
  await expect(coach.getByText('Tu solicitud de cambio se retiró porque cambió tu ficha del equipo. Puedes mandarla de nuevo.')).toBeVisible();
  await visit(coach, '/panel/mi-perfil');
  await expect(coach.getByText('Tu cuenta todavía no está ligada a tu ficha del equipo.')).toBeVisible();

  // Se vuelve a ligar, como estaba.
  await ficha.selectOption({ label: 'Gaby' });
  await duena.getByRole('button', { name: 'Guardar ficha' }).click();
  await expect(duena.getByText('Guardado', { exact: true })).toBeVisible();
  await coach.reload();
  await expect(coach.getByRole('heading', { name: 'Mi perfil', level: 1 })).toBeVisible();
  await expect(coach.getByText('Tu cuenta todavía no está ligada', { exact: false })).toHaveCount(0);
});

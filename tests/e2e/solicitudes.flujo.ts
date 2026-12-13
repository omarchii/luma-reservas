import { expect, test, type Browser, type Page } from '@playwright/test';
import { COACH, DUENA, VERTICAL, revisarAccesibilidad, uploadPhoto, visit } from './helpers';

// Proyecto "solicitudes" (playwright.config.ts): corre al final, después de computadora y teléfono,
// porque estos avisos llegan a la dueña y a la coach de prueba, y avisos.spec.ts revisa que la
// pantalla de Avisos de la dueña esté vacía en los dos tamaños.
// Las pruebas siguen una historia (proponer, aprobar, pedir un ajuste, retirar): se corren en orden.
test.describe.configure({ mode: 'serial' });

let coach: Page;
let duena: Page;

async function open(browser: Browser, storageState: string) {
  const context = await browser.newContext({ storageState, baseURL: test.info().project.use.baseURL, locale: 'es-MX' });
  return context.newPage();
}

const bell = (p: Page, name: string) => p.getByLabel(name, { exact: true }).locator('visible=true');

/** Deja los avisos de esa persona en cero, así la historia no depende de lo que hicieron otras pruebas. */
async function markAllRead(p: Page) {
  await visit(p, '/panel/avisos');
  const button = p.getByRole('button', { name: 'Marcar todos como leídos' });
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
  await coach.getByLabel('Tu presentación', { exact: true }).fill('Bio de prueba desde el navegador.');
  // Mientras escribe, va en el paso 1 del camino.
  await expect(coach.getByRole('listitem').filter({ hasText: 'Tú propones' })).toHaveAttribute('aria-current', 'step');
  await coach.getByRole('button', { name: 'Mandar a revisión' }).click();
  await expect(coach.getByText('Propuesta mandada. Te avisamos cuando la revisen.')).toBeVisible();
  await expect(coach.getByText('Gerencia lo está revisando')).toBeVisible();
  await expect(coach.getByText('Pediste cambiar la presentación', { exact: false })).toBeVisible();
  await expect(coach.getByRole('listitem').filter({ hasText: 'Gerencia revisa' })).toHaveAttribute('aria-current', 'step');

  // Corrige la propuesta: ahora también la certificación.
  await coach.getByLabel('Certificación', { exact: true }).fill('Stott Pilates Reformer');
  await coach.getByRole('button', { name: 'Mandar corrección' }).click();
  await expect(coach.getByText('Listo, corregiste tu propuesta. Gerencia la revisará.')).toBeVisible();
  await expect(coach.getByText('Pediste cambiar la presentación y la certificación', { exact: false })).toBeVisible();

  // Corregir cierra el aviso anterior: la dueña ve uno solo, y el número en Equipo.
  await visit(duena, '/panel');
  await expect(bell(duena, 'Avisos, 1 sin leer')).toBeVisible();
  await visit(duena, '/panel/ajustes');
  await expect(duena.getByRole('link', { name: /^Equipo/ })).toContainText('1 cambio por revisar');
});

test('en el Inicio, «Te esperan» trae la propuesta y «Revisar» abre esa solicitud', async () => {
  await visit(duena, '/panel');
  const tarjeta = duena.getByRole('region', { name: /^Te esperan/ }).getByRole('listitem').filter({ hasText: 'Gaby propuso un cambio a su perfil' });
  await expect(tarjeta).toHaveCount(1);
  await tarjeta.getByRole('link', { name: /^Revisar/ }).click();
  // Es la primera vez que se abre esa página: el servidor de desarrollo la compila (de 4 a 8 s).
  await expect(duena).toHaveURL(/\/panel\/equipo\/solicitudes\/[0-9a-f-]{36}$/, { timeout: 30_000 });
  await expect(duena.getByRole('heading', { name: 'Gaby propone 2 cambios', level: 1 })).toBeVisible();
});

test('la dueña abre el aviso, ajusta el texto, aprueba, deshace y vuelve a aprobar; la coach ve la respuesta', async () => {
  // La prueba anterior la deja en esta misma solicitud: el aviso redirige a la misma dirección, toHaveURL pasaría al
  // instante y, si la respuesta llega con el desplegable aún montado, Next vuelve a montar la página y borra lo escrito.
  await visit(duena, '/panel');
  await bell(duena, 'Avisos, 1 sin leer').click();
  // En computadora los avisos se despliegan bajo la campana; el aviso lleva la foto de quien lo originó y el renglón
  // entero abre la misma solicitud (sin botón «Revisar»). Su nombre termina con cuándo llegó, por eso es con expresión.
  const avisos = duena.getByRole('dialog', { name: 'Avisos' });
  const aviso = avisos.getByRole('button', { name: /Gaby corrigió su solicitud: ahora pide cambiar la presentación y la certificación/ });
  await expect(aviso).toBeVisible();
  await expect(avisos.getByRole('button', { name: 'Revisar', exact: true })).toHaveCount(0);
  await aviso.click();
  // El aviso redirige desde una acción del servidor, que arma ahí mismo la página de la solicitud. Si esta prueba es la
  // primera que la abre, el servidor de desarrollo la compila (de 4 a 8 s), más que los 5 s de espera normales.
  await expect(duena).toHaveURL(/\/panel\/equipo\/solicitudes\/[0-9a-f-]{36}$/, { timeout: 30_000 });
  await expect(duena.getByRole('heading', { name: 'Gaby propone 2 cambios', level: 1 })).toBeVisible();
  // La acción del aviso ya terminó: la campana ya no lo cuenta.
  await expect(bell(duena, 'Avisos, ninguno nuevo')).toBeVisible();

  await duena.getByRole('button', { name: 'Ajustar el texto' }).click();
  const bio = duena.getByRole('region', { name: 'Presentación' }).getByLabel('Ajusta su texto');
  await expect(bio).toHaveValue('Bio de prueba desde el navegador.');
  // Al abrir, el foco va al primer campo: si se escribe antes de que llegue, el texto cae ahí.
  await expect(duena.locator('#review-certification')).toBeFocused();
  await bio.fill('Bio ajustada por la dueña.');
  // Con el texto a medias, el buscador también pregunta; cancelar deja lo escrito.
  const solicitud = duena.url();
  await duena.getByRole('region', { name: 'Barra de arriba' }).getByRole('button', { name: /^Buscar/ }).click();
  await duena.getByRole('combobox', { name: 'Buscar' }).fill('galería');
  await duena.keyboard.press('Enter');
  const pregunta = duena.getByRole('alertdialog', { name: '¿Salir sin guardar?' });
  await expect(pregunta).toBeVisible();
  await pregunta.getByRole('button', { name: 'Cancelar' }).click();
  await expect(pregunta).toBeHidden();
  await expect(duena).toHaveURL(solicitud);
  await expect(bio).toHaveValue('Bio ajustada por la dueña.');
  await duena.getByRole('button', { name: 'Aprobar con mis ajustes' }).click();

  // La solicitud misma cuenta lo que pasó.
  const approved = duena.getByRole('heading', { name: 'Aprobado. Gracias.', level: 1 });
  await expect(approved).toBeVisible();
  await expect(approved).toBeFocused();
  await expect(duena.getByText('El perfil nuevo de Gaby se sumó a tus cambios sin publicar. Ella ya recibió el aviso.')).toBeVisible();
  const publishLabel = /^(Revisar y publicar \d+ cambios?|Ver Publicar)$/;
  await expect(duena.getByRole('button', { name: publishLabel })).toBeVisible();
  // La tarjeta es chica: 260 px como mucho, con 16 px de margen del fondo.
  const approvedCard = duena.locator('figure .web-scope').first();
  const cardWidth = (await approvedCard.boundingBox())!.width;
  expect(cardWidth).toBeGreaterThanOrEqual(200);
  expect(cardWidth).toBeLessThanOrEqual(276);
  // "Revisar y publicar" abre el panel lateral (en computadora).
  await duena.getByRole('button', { name: publishLabel }).click();
  await expect(duena.getByRole('dialog')).toBeVisible();
  await duena.keyboard.press('Escape');
  await expect(duena.getByRole('dialog')).toHaveCount(0);
  await expect(duena).toHaveURL(/\/panel\/equipo\/solicitudes\/[0-9a-f-]{36}$/);
  await visit(coach, '/panel/avisos');
  await expect(coach.getByText('Aprobaron tu cambio de la presentación y la certificación. Se verá en la página cuando se publique.')).toBeVisible();

  // Deshacer regresa a la revisión, con el foco en su título, y le quita el aviso a la coach (no lo había leído).
  // A quien deshace no le llega un aviso nuevo: ya está viendo la solicitud.
  await duena.getByRole('button', { name: 'Deshacer la aprobación' }).click();
  await expect(duena.getByText('Deshiciste la aprobación. La solicitud sigue por revisar.')).toBeVisible();
  const review = duena.getByRole('heading', { name: 'Gaby propone 2 cambios', level: 1 });
  await expect(review).toBeVisible();
  await expect(review).toBeFocused();
  await expect(bell(duena, 'Avisos, ninguno nuevo')).toBeVisible();
  await coach.reload();
  await expect(coach.getByText('Aprobaron tu cambio de la presentación y la certificación. Se verá en la página cuando se publique.')).toHaveCount(0);

  // La solicitud vuelve con lo que mandó la coach, sin el ajuste: se ajusta otra vez y se aprueba.
  await duena.getByRole('button', { name: 'Ajustar el texto' }).click();
  await expect(bio).toHaveValue('Bio de prueba desde el navegador.');
  // Al abrir, el foco va al primer campo: si se escribe antes de que llegue, el texto cae ahí.
  await expect(duena.locator('#review-certification')).toBeFocused();
  await bio.fill('Bio ajustada por la dueña.');
  await duena.getByRole('button', { name: 'Aprobar con mis ajustes' }).click();
  // Al volver a abrirla después de aprobar, sale otra vez "Aprobado".
  await expect(approved).toBeVisible();
  await expect(approved).toBeFocused();
  await duena.reload();
  await expect(approved).toBeVisible();
  // Al volver a abrirla, el título no toma el foco: no acaba de responderse.
  await expect(approved).not.toBeFocused();
  await expect(duena.getByRole('button', { name: 'Deshacer la aprobación' })).toBeVisible();
  // La solicitud aprobada pasa axe (accesibilidad.spec.ts no la puede preparar sin cambiar los avisos de las demás pruebas).
  await revisarAccesibilidad(duena);
  await duena.getByRole('link', { name: 'Volver al equipo' }).click();
  await expect(duena).toHaveURL(/\/panel\/equipo$/);
  await expect(duena.getByText('No hay solicitudes.', { exact: false })).toBeVisible();
  await expect(bell(duena, 'Avisos, ninguno nuevo')).toBeVisible();
  await visit(duena, '/panel/ajustes');
  await expect(duena.getByRole('link', { name: /^Equipo/ })).not.toContainText('por revisar');

  // La respuesta le llega como aviso a la coach (sus avisos anteriores se marcaron como leídos al empezar).
  await visit(coach, '/panel/avisos');
  await expect(bell(coach, 'Avisos, 1 sin leer')).toBeVisible();
  await expect(coach.getByText('Aprobaron tu cambio de la presentación y la certificación. Se verá en la página cuando se publique.')).toBeVisible();
  await visit(coach, '/panel/mi-perfil');
  await expect(coach.getByText('Gerencia aceptó tus cambios')).toBeVisible();
  await expect(coach.getByRole('listitem').filter({ hasText: 'Sale en la página' })).toHaveAttribute('aria-current', 'step');
  // Su tarjeta (la columna de la derecha en computadora): "Como quedaría" trae lo aprobado; "Hoy en tu página", lo de antes.
  const card = coach.getByRole('complementary', { name: 'Tu tarjeta', exact: true });
  await expect(card).toContainText('Bio ajustada por la dueña.');
  await expect(card).toContainText('Stott Pilates Reformer');
  await card.getByRole('radio', { name: 'Hoy en tu página' }).click();
  await expect(card.getByRole('radio', { name: 'Hoy en tu página' })).toBeChecked();
  await expect(card).not.toContainText('Bio ajustada por la dueña.');
});

test('la dueña le pide un ajuste a una foto con un mensaje y la coach lo ve', async () => {
  await visit(coach, '/panel/mi-perfil');
  await uploadPhoto(coach, VERTICAL);
  await expect(coach.getByText('Listo, la foto se subió.')).toBeVisible();
  await coach.getByRole('button', { name: 'Mandar a revisión' }).click();
  await expect(coach.getByText('Pediste cambiar la foto', { exact: false })).toBeVisible();

  await visit(duena, '/panel/equipo');
  await duena.getByRole('link', { name: 'Gaby pidió cambiar la foto' }).click();
  await expect(duena.getByRole('img', { name: 'Foto actual de Gaby' })).toBeVisible();
  await expect(duena.getByRole('img', { name: 'Foto nueva que mandó Gaby' })).toBeVisible();
  // Solo cambió la foto: no hay texto que ajustar.
  await expect(duena.getByRole('button', { name: 'Ajustar el texto' })).toHaveCount(0);
  await duena.getByRole('button', { name: 'Pedirle un ajuste' }).click();
  const sheet = duena.getByRole('dialog', { name: 'Pedirle un ajuste a Gaby' });
  const message = sheet.getByLabel('Mensaje para Gaby');

  // Sin mensaje no se manda.
  await sheet.getByRole('button', { name: 'Mandar a Gaby' }).click();
  await expect(sheet.getByText('Escríbele qué ajustar.')).toBeVisible();
  await expect(message).toBeFocused();

  // Un motivo de un toque escribe el mensaje, y se puede cambiar antes de mandarlo.
  await sheet.getByRole('button', { name: 'Foto movida o oscura' }).click();
  await expect(sheet.getByRole('button', { name: 'Foto movida o oscura' })).toHaveAttribute('aria-pressed', 'true');
  await expect(message).toHaveValue('La foto se ve movida u oscura. ¿Me mandas otra con más luz?');
  await expect(sheet.getByText('Escríbele qué ajustar.')).toHaveCount(0);
  await message.fill('La foto salió muy oscura, manda otra con más luz.');
  await sheet.getByRole('button', { name: 'Mandar a Gaby' }).click();
  await expect(duena.getByRole('heading', { name: 'Mensaje mandado.', level: 1 })).toBeFocused();
  await expect(duena.getByText('Gaby recibió tu mensaje y puede ajustar su propuesta. Su perfil en tu página se queda como estaba.')).toBeVisible();
  await expect(duena.getByText('Le escribiste', { exact: true })).toBeVisible();
  await expect(duena.getByText('La foto salió muy oscura, manda otra con más luz.', { exact: true })).toBeVisible();
  await expect(duena.getByRole('button', { name: 'Deshacer la aprobación' })).toHaveCount(0);
  await duena.getByRole('link', { name: 'Volver al equipo' }).click();
  await expect(duena).toHaveURL(/\/panel\/equipo$/);

  // La coach ve el mensaje y quién se lo pidió.
  await visit(coach, '/panel/avisos');
  await expect(coach.getByText('Ximena te pidió un ajuste a tu cambio de la foto. Entra para leerlo.')).toBeVisible();
  await visit(coach, '/panel/mi-perfil');
  await expect(coach.getByText('Ximena no aceptó el cambio')).toBeVisible();
  await expect(coach.getByText('La foto salió muy oscura, manda otra con más luz.')).toBeVisible();
  // El turno regresó a ella: el paso marcado es «Tú propones», no «Gerencia revisa».
  await expect(coach.getByRole('listitem').filter({ hasText: 'Tú propones' })).toHaveAttribute('aria-current', 'step');
  await expect(coach.getByRole('listitem').filter({ hasText: 'Gerencia revisa' })).not.toHaveAttribute('aria-current', 'step');
});

test('la coach manda otra vez y retira su propuesta, con deshacer', async () => {
  // Después de un ajuste, el formulario parte de lo que mandó: puede mandarlo de nuevo tal cual.
  await visit(coach, '/panel/mi-perfil');
  await coach.getByRole('button', { name: 'Corregir y mandar otra vez' }).click();
  await expect(coach.getByLabel('Tu presentación', { exact: true })).toBeFocused();
  await coach.getByRole('button', { name: 'Mandar a revisión' }).click();
  await expect(coach.getByText('Gerencia lo está revisando')).toBeVisible();

  await visit(duena, '/panel');
  await expect(bell(duena, 'Avisos, 1 sin leer')).toBeVisible();

  // Retirar es al momento; Deshacer vuelve a mandar la misma propuesta.
  await coach.getByRole('button', { name: 'Cancelarlo' }).click();
  await expect(coach.getByText('Retiraste tu propuesta. Tu perfil queda como estaba.')).toBeVisible();
  await expect(coach.getByText('Gerencia lo está revisando')).toHaveCount(0);
  await expect(coach.getByRole('heading', { name: 'Así te ven en LÜMA', level: 1 })).toBeFocused();
  await coach.getByRole('button', { name: 'Deshacer' }).click();
  await expect(coach.getByText('Listo, tu propuesta volvió a revisión.')).toBeVisible();
  await expect(coach.getByText('Pediste cambiar la foto', { exact: false })).toBeVisible();

  // Ahora sí la retira.
  await coach.getByRole('button', { name: 'Cancelarlo' }).click();
  await expect(coach.getByText('Gerencia lo está revisando')).toHaveCount(0);

  // Retirar cierra el aviso de la dueña y quita la solicitud de Equipo.
  await visit(duena, '/panel/equipo');
  await expect(bell(duena, 'Avisos, ninguno nuevo')).toBeVisible();
  await expect(duena.getByText('No hay solicitudes.', { exact: false })).toBeVisible();
});

test('al cambiar la ficha de la coach se avisa que se retira su solicitud', async () => {
  // Lo retirado no se vuelve a ofrecer al recargar: el formulario parte de su perfil de ahora.
  await visit(coach, '/panel/mi-perfil');
  await expect(coach.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
  await coach.getByLabel('Tu presentación', { exact: true }).fill('Otra bio para revisar.');
  await coach.getByRole('button', { name: 'Mandar a revisión' }).click();
  await expect(coach.getByText('Gerencia lo está revisando')).toBeVisible();

  await visit(duena, '/panel/usuarios');
  await duena.getByRole('link', { name: /Coach Prueba/ }).click();
  const ficha = duena.getByRole('button', { name: 'Su ficha del equipo' });
  const hoja = duena.getByRole('dialog', { name: 'La ficha de Coach Prueba en el equipo' });
  const warning = hoja.getByText('Si cambias su ficha, se retira la solicitud que tiene en revisión.');
  await ficha.click();
  await expect(hoja.getByRole('radio', { name: 'Gaby' })).toBeChecked();
  await expect(warning).toHaveCount(0);
  await hoja.getByRole('radio', { name: 'Todavía no tiene ficha' }).check();
  await expect(warning).toBeVisible();
  await hoja.getByRole('button', { name: 'Guardar' }).click();
  await expect(duena.getByText('Listo. Se retiró la solicitud que tenía en revisión.')).toBeVisible();
  await expect(hoja).toHaveCount(0);

  await visit(coach, '/panel/avisos');
  await expect(coach.getByText('Tu solicitud de cambio se retiró porque cambió tu ficha del equipo. Puedes mandarla de nuevo.')).toBeVisible();
  await visit(coach, '/panel/mi-perfil');
  await expect(coach.getByText('Tu cuenta todavía no está ligada a tu ficha del equipo.')).toBeVisible();

  // Se vuelve a ligar, como estaba.
  await ficha.click();
  await hoja.getByRole('radio', { name: 'Gaby' }).check();
  await hoja.getByRole('button', { name: 'Guardar' }).click();
  await expect(duena.getByText('Listo, ya quedó.', { exact: true })).toBeVisible();
  await coach.reload();
  await expect(coach.getByRole('heading', { name: 'Así te ven en LÜMA', level: 1 })).toBeVisible();
  await expect(coach.getByText('Tu cuenta todavía no está ligada', { exact: false })).toHaveCount(0);
});

test('un aviso no borra lo escrito: a la misma pantalla no la vuelve a montar y a otra pregunta antes de salir', async () => {
  // La coach manda una propuesta: a la dueña le llega un aviso que lleva a la solicitud.
  await visit(coach, '/panel/mi-perfil');
  await coach.getByLabel('Tu presentación', { exact: true }).fill('Bio para probar el aviso.');
  await coach.getByRole('button', { name: 'Mandar a revisión' }).click();
  await expect(coach.getByText('Gerencia lo está revisando')).toBeVisible();

  // La dueña ya está en esa solicitud, con el texto a medias.
  await visit(duena, '/panel/equipo');
  await duena.getByRole('link', { name: 'Gaby pidió cambiar la presentación' }).click();
  await expect(duena.getByRole('heading', { name: /^Gaby propone/, level: 1 })).toBeVisible();
  const solicitud = duena.url();
  await duena.getByRole('button', { name: 'Ajustar el texto' }).click();
  const bio = duena.getByRole('region', { name: 'Presentación' }).getByLabel('Ajusta su texto');
  await bio.fill('Bio a medias');

  // Toca el aviso, que lleva a esta misma pantalla, y sigue escribiendo mientras contesta el servidor. Antes se perdía
  // lo escrito 1 de cada 3 veces: cuando la respuesta llegaba con el desplegable todavía cerrándose (220 ms). Para que
  // pase siempre igual, aquí el desplegable tarda 4 s en irse y la acción se retrasa 0.8 s: lo escrito cae antes de la
  // respuesta y la respuesta llega con el desplegable montado.
  await duena.addStyleTag({ content: '[data-ending-style] { transition-duration: 4s !important; }' });
  await duena.route('**/panel/**', async (r) => {
    if (r.request().method() === 'POST' && r.request().headers()['next-action']) await new Promise((ok) => setTimeout(ok, 800));
    await r.continue();
  });
  await bell(duena, 'Avisos, 1 sin leer').click();
  const avisos = duena.getByRole('dialog', { name: 'Avisos' });
  await avisos.getByRole('button', { name: /^Sin leer: Gaby pidió cambiar la presentación/ }).click();
  await bio.pressSequentially(' y escrita mientras');
  // La acción ya terminó y la pantalla se refrescó: la campana ya no lo cuenta. Lo escrito sigue, sin preguntar.
  await expect(bell(duena, 'Avisos, ninguno nuevo')).toBeVisible();
  await duena.unroute('**/panel/**');
  await expect(bio).toHaveValue('Bio a medias y escrita mientras');
  await expect(duena.getByRole('alertdialog', { name: '¿Salir sin guardar?' })).toHaveCount(0);
  await expect(duena).toHaveURL(solicitud);

  // La coach corrige: llega otro aviso a la dueña, que ahora empieza a agregar a una persona.
  await coach.getByLabel('Certificación', { exact: true }).fill('Stott Pilates Reformer y Mat');
  await coach.getByRole('button', { name: 'Mandar corrección' }).click();
  await expect(coach.getByText('Listo, corregiste tu propuesta. Gerencia la revisará.')).toBeVisible();
  // Lo escrito en la solicitud se deja: el aviso del navegador al irse, si sale, se acepta.
  duena.once('dialog', (d) => d.accept());
  await visit(duena, '/panel/usuarios/nueva');
  const nombre = duena.getByLabel('Nombre', { exact: true });
  await nombre.fill('Persona a medias');

  // Un aviso que lleva a otra pantalla pregunta «¿Salir sin guardar?»; cancelar deja lo escrito y no se va.
  await bell(duena, 'Avisos, 1 sin leer').click();
  // Hay avisos viejos con la misma frase (la primera historia): el de arriba es el más nuevo.
  const corrigio = avisos.getByRole('button', { name: /Gaby corrigió su solicitud/ }).first();
  await expect(corrigio).toHaveAccessibleName(/^Sin leer: /);
  await corrigio.click();
  const pregunta = duena.getByRole('alertdialog', { name: '¿Salir sin guardar?' });
  await expect(pregunta).toBeVisible();
  await pregunta.getByRole('button', { name: 'Cancelar' }).click();
  await expect(pregunta).toBeHidden();
  // El aviso tocado ya no existe: el foco vuelve a la campana.
  await expect(bell(duena, 'Avisos, ninguno nuevo')).toBeFocused();
  await expect(duena).toHaveURL(/\/panel\/usuarios\/nueva$/);
  await expect(nombre).toHaveValue('Persona a medias');

  // Con «Salir sin guardar» sí va a la solicitud.
  await bell(duena, 'Avisos, ninguno nuevo').click();
  await corrigio.click();
  await pregunta.getByRole('button', { name: 'Salir sin guardar' }).click();
  await expect(duena).toHaveURL(/\/panel\/equipo\/solicitudes\/[0-9a-f-]{36}$/);
  await expect(duena.getByRole('heading', { name: /^Gaby propone/, level: 1 })).toBeVisible();

  // Se deja como estaba: la coach retira su propuesta.
  await coach.getByRole('button', { name: 'Cancelarlo' }).click();
  await expect(coach.getByText('Gerencia lo está revisando')).toHaveCount(0);
});

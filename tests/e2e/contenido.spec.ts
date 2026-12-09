import { expect, test, type Locator, type Page, type Response, type TestInfo } from '@playwright/test';
import { ALTA, ANCHA, CHICA, COACH, DUENA, HORIZONTAL, PHOTO_SRC, VERTICAL, expectPhotoShape, reload, uploadPhoto, visit } from './helpers';
import { SEED_SETTINGS } from '../../src/lib/content/seed-data';
import { SAVED_FOR_PUBLISH } from '../../src/lib/messages';

const VIEW_AS_BLOCKED = 'Estás usando "Ver como". Vuelve a tu cuenta para hacer cambios.';

// Los dos proyectos (computadora y teléfono) usan la misma base. Lo que cambia datos que la otra
// corrida también ve (el contacto, el orden del equipo, Ver como) se prueba solo en computadora. Lo
// demás usa datos propios de cada proyecto (otra persona del equipo, otro espacio de la galería).
function soloComputadora(info: TestInfo) {
  test.skip(info.project.name !== 'computadora', 'Cambia datos que comparten los dos proyectos: solo en computadora.');
}

test.describe('Datos del estudio, con la dueña', () => {
  test.use({ storageState: DUENA });

  // Una barra por pantalla (save-bar.tsx): "Guardar cambios" y "Descartar".
  const save = (p: Page) => p.getByRole('button', { name: 'Guardar cambios' });
  const saved = (p: Page) => p.getByText(SAVED_FOR_PUBLISH, { exact: true });

  test('teléfono y WhatsApp: un solo formato, y pueden ser distintos', async ({ page }, info) => {
    soloComputadora(info);
    await visit(page, '/panel/estudio');
    const contacto = page.getByRole('region', { name: 'Contacto' });
    await contacto.getByLabel('Teléfono').fill('+52 998 000 1111');
    // Traen el mismo número: el WhatsApp lo sigue hasta que se separan.
    const same = contacto.getByRole('switch', { name: 'Es el mismo número' });
    await expect(same).toBeChecked();
    await same.click();
    await contacto.getByLabel('WhatsApp').fill('9980003333999');
    await expect(contacto.getByLabel('WhatsApp')).toHaveValue('998 000 3333');
    await expect(page.getByRole('complementary', { name: 'Vista previa' }).getByText('+52 998 000 3333')).toBeVisible();
    await expect(page.getByText('Tienes cambios sin guardar', { exact: true })).toBeVisible();
    await save(page).click();
    await expect(saved(page)).toBeVisible();
    await expect(contacto.getByLabel('WhatsApp')).toHaveValue('998 000 3333');
    await expect(save(page)).toBeHidden();

    await reload(page);
    const again = page.getByRole('region', { name: 'Contacto' });
    await expect(again.getByLabel('Teléfono')).toHaveValue('998 000 1111');
    await expect(again.getByLabel('WhatsApp')).toHaveValue('998 000 3333');
    // Se juntan otra vez (las demás pruebas cambian solo el teléfono).
    await again.getByRole('switch', { name: 'Es el mismo número' }).click();
    await save(page).click();
    await expect(saved(page)).toBeVisible();
  });

  test('cambia el teléfono y el Instagram y los guarda de una vez', async ({ page }, info) => {
    soloComputadora(info);
    const stamp = String(Date.now()).slice(-7);
    const telefono = `+52 998 ${stamp.slice(0, 3)} ${stamp.slice(3)}`;
    const instagram = `https://instagram.com/luma${stamp}`;
    await visit(page, '/panel/estudio');
    await page.getByRole('region', { name: 'Contacto' }).getByLabel('Teléfono').fill(telefono);
    await page.getByRole('region', { name: 'Redes y reservas' }).getByLabel('Instagram').fill(instagram);
    // La vista previa ya lo muestra antes de guardar.
    await expect(page.getByRole('complementary', { name: 'Vista previa' }).getByText(telefono)).toBeVisible();
    await save(page).click();
    await expect(saved(page)).toBeVisible();
    await expect(save(page)).toBeHidden();

    await reload(page);
    await expect(page.getByRole('region', { name: 'Contacto' }).getByLabel('Teléfono')).toHaveValue(telefono.slice(4));
    await expect(page.getByRole('region', { name: 'Redes y reservas' }).getByLabel('Instagram')).toHaveValue(instagram);
  });

  test('un dato malo no guarda los demás', async ({ page }) => {
    // No guarda nada: corre en los dos tamaños.
    await visit(page, '/panel/estudio');
    const telefono = page.getByRole('region', { name: 'Contacto' }).getByLabel('Teléfono');
    const before = await telefono.inputValue();
    await telefono.fill('+52 998 000 9999');
    const direccion = page.getByRole('region', { name: 'Dirección' }).getByLabel('Calle y local');
    await direccion.fill('');
    await save(page).click();
    await expect(page.getByText('Corrige 1 dato para guardar', { exact: true })).toBeVisible();
    await expect(direccion).toHaveAttribute('aria-invalid', 'true');
    await expect(direccion).toBeFocused();
    await expect(saved(page)).toHaveCount(0);

    // Al corregirlo, el error se va al momento.
    await direccion.fill('Plaza Vivo');
    await expect(direccion).not.toHaveAttribute('aria-invalid', 'true');

    // El código postal solo acepta números, y lleva 5.
    const cp = page.getByRole('region', { name: 'Dirección' }).getByLabel('Código postal');
    await cp.fill('CP 77 5');
    await expect(cp).toHaveValue('775');
    await cp.blur();
    await expect(page.getByText('El código postal lleva 5 números.')).toBeVisible();

    await page.getByRole('button', { name: 'Descartar' }).click();
    await reload(page);
    await expect(page.getByRole('region', { name: 'Contacto' }).getByLabel('Teléfono')).toHaveValue(before);
  });

  const ventana = (p: Page) => p.getByRole('dialog', { name: 'Horario del estudio' });
  const dia = (p: Page, n: string) => ventana(p).getByRole('group', { name: n, exact: true });

  /** Abre la ventana y deja a la vista las horas de un día (en el celular se abre al tocarlo). */
  async function abreDia(p: Page, n: string) {
    if (!(await ventana(p).isVisible())) await p.getByRole('button', { name: 'Cambiar horario' }).click();
    const renglon = dia(p, n).getByRole('button', { name: new RegExp(`^${n}`), expanded: false });
    if (await renglon.filter({ visible: true }).count()) await renglon.first().click();
  }
  async function eligeHora(p: Page, n: string, lado: 'abre' | 'cierra', cual: 'first' | 'last', hora: string) {
    await dia(p, n).getByRole('button', { name: new RegExp(`^${n}, ${lado} a las`) })[cual]().click();
    await p.getByRole('button', { name: hora, exact: true }).click();
  }

  test('el horario: la pregunta sale al cambiar un día, copia a otros y se deshace', async ({ page }) => {
    // No guarda nada: corre en los dos tamaños.
    await visit(page, '/panel/estudio');
    await abreDia(page, 'Miércoles');
    await expect(ventana(page).getByText('¿Igual en otros días?')).toHaveCount(0);
    await eligeHora(page, 'Miércoles', 'cierra', 'last', '9:00 p. m.');
    // Solo la pregunta; los días y Copiar salen al tocarla.
    await expect(page.getByRole('button', { name: 'Copiar', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: '¿Igual en otros días?' }).click();
    const copiar = page.getByRole('group', { name: 'Copiar las horas del Miércoles' });
    await expect(copiar.getByRole('button', { name: 'Lunes' })).toHaveAttribute('aria-pressed', 'true');
    await expect(copiar.getByRole('button', { name: 'Domingo' })).toHaveAttribute('aria-pressed', 'false');
    await expect(copiar.getByRole('button', { name: 'Miércoles' })).toBeDisabled();
    for (const n of ['Lunes', 'Martes', 'Jueves', 'Viernes']) await copiar.getByRole('button', { name: n }).click();
    await copiar.getByRole('button', { name: 'Copiar', exact: true }).click();
    await expect(ventana(page).getByText('Quedó igual en Sábado')).toBeVisible();
    await ventana(page).getByRole('button', { name: 'Deshacer' }).click();
    await expect(ventana(page).getByText('Quedó igual en Sábado')).toHaveCount(0);

    // Cerrar sin guardar no pierde nada: Deshacer vuelve a abrir la ventana con los cambios.
    await ventana(page).getByRole('button', { name: 'Cancelar' }).click();
    await expect(ventana(page)).toBeHidden();
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await abreDia(page, 'Miércoles');
    await expect(dia(page, 'Miércoles').getByRole('button', { name: 'Miércoles, cierra a las 9:00 p. m.' })).toBeVisible();
  });

  test('el horario se guarda de una vez y el texto se arma solo', async ({ page }, info) => {
    soloComputadora(info);
    await visit(page, '/panel/estudio');
    // Algo a medio escribir en otra tarjeta se queda como está.
    const correo = page.getByRole('region', { name: 'Contacto' }).getByLabel('Correo');
    await correo.fill('a-medias@prueba.mx');
    const horario = page.getByRole('region', { name: 'Horario' });
    await expect(horario.getByText('Lunes a Sábado')).toBeVisible();
    await abreDia(page, 'Miércoles');
    await dia(page, 'Miércoles').getByRole('switch').click();
    await ventana(page).getByRole('button', { name: 'Guardar horario' }).click();
    await expect(saved(page)).toBeVisible();
    await expect(ventana(page)).toBeHidden();
    await expect(horario.getByText('Lun, Mar, Jue, Vie y Sáb')).toBeVisible();
    await expect(horario.getByText('Miércoles y Domingo')).toBeVisible();
    await expect(page.getByRole('complementary', { name: 'Vista previa' }).getByText('Miércoles y Domingo: Cerrado').first()).toBeVisible();
    await expect(correo).toHaveValue('a-medias@prueba.mx');
    await page.getByRole('button', { name: 'Descartar' }).click();

    // De vuelta: al abrir el día otra vez toma las horas de los demás.
    await reload(page);
    await abreDia(page, 'Miércoles');
    await dia(page, 'Miércoles').getByRole('switch').click();
    await ventana(page).getByRole('button', { name: 'Guardar horario' }).click();
    await expect(horario.getByText('Lunes a Sábado')).toBeVisible();
  });

  test('el horario: si otra pestaña lo cambió, se avisa en la ventana', async ({ page }, info) => {
    soloComputadora(info);
    const other = await page.context().newPage();
    await visit(page, '/panel/estudio');
    await visit(other, '/panel/estudio');
    const guarda = (p: Page) => ventana(p).getByRole('button', { name: 'Guardar horario' }).click();
    await abreDia(page, 'Sábado');
    await eligeHora(page, 'Sábado', 'cierra', 'last', '8:00 p. m.');
    await guarda(page);
    await expect(ventana(page)).toBeHidden();
    await abreDia(other, 'Lunes');
    await eligeHora(other, 'Lunes', 'cierra', 'last', '7:00 p. m.');
    await guarda(other);
    await expect(ventana(other).getByText('Alguien más cambió esto hace un momento.')).toBeVisible();
    await ventana(other).getByRole('button', { name: 'Ver lo nuevo' }).click();
    await expect(dia(other, 'Sábado').getByRole('button', { name: 'Sábado, cierra a las 8:00 p. m.' })).toBeVisible();
    await expect(dia(other, 'Lunes').getByRole('button', { name: 'Lunes, cierra a las 10:00 p. m.' })).toBeVisible();
    await eligeHora(other, 'Sábado', 'cierra', 'last', '10:00 p. m.');
    await guarda(other);
    await expect(other.getByRole('region', { name: 'Horario' }).getByText('Lunes a Sábado')).toBeVisible();
    await other.close();
  });

  test('si otra pestaña guardó antes: Ver lo nuevo y Guardar lo mío', async ({ page }, info) => {
    soloComputadora(info);
    const other = await page.context().newPage();
    await visit(page, '/panel/estudio');
    await visit(other, '/panel/estudio');
    const mail = (p: Page) => p.getByRole('region', { name: 'Contacto' }).getByLabel('Correo');
    const conflict = (p: Page) => p.getByRole('alert').filter({ hasText: 'Alguien más cambió esto hace un momento.' });
    // El correo del estudio sale en Términos (politicas.alumna.ts, misma base): al final se regresa el de antes.
    const original = await mail(page).inputValue();
    expect(original).toContain('@');

    await mail(page).fill('primera@prueba.mx');
    await save(page).click();
    await expect(saved(page)).toBeVisible();

    // La otra pestaña todavía tenía lo de antes: no pisa lo guardado sin avisar.
    await mail(other).fill('segunda@prueba.mx');
    await save(other).click();
    await expect(conflict(other)).toBeVisible();
    await expect(conflict(other)).toBeFocused();
    await other.getByRole('button', { name: 'Ver lo nuevo' }).click();
    await expect(mail(other)).toHaveValue('primera@prueba.mx');
    await expect(conflict(other)).toHaveCount(0);

    // Otra vuelta: esta vez gana lo de la segunda pestaña, sabiéndolo.
    await mail(page).fill('tercera@prueba.mx');
    await save(page).click();
    await expect(mail(page)).toHaveValue('tercera@prueba.mx');
    await expect(save(page)).toBeHidden();
    await mail(other).fill('segunda@prueba.mx');
    await save(other).click();
    await expect(conflict(other)).toBeVisible();
    await other.getByRole('button', { name: 'Guardar lo mío' }).click();
    await expect(conflict(other)).toHaveCount(0);
    await expect(save(other)).toBeHidden();

    await reload(page);
    await expect(mail(page)).toHaveValue('segunda@prueba.mx');

    // Regresa el correo de antes, para que las pruebas de después no dependan del orden.
    await mail(page).fill(original);
    await save(page).click();
    await expect(saved(page)).toBeVisible();
    await reload(page);
    await expect(mail(page)).toHaveValue(original);
  });

  // El correo del estudio sale en Términos de la app de las alumnas (politicas.alumna.ts), que corre después en la misma
  // base: «si otra pestaña guardó antes» lo deja como lo sembró e2e-prepare, también si falla a la mitad.
  test.afterEach(async ({ page }, info) => {
    if (info.title !== 'si otra pestaña guardó antes: Ver lo nuevo y Guardar lo mío' || info.status === 'skipped') return;
    for (const otra of page.context().pages()) if (otra !== page) await otra.close();
    await visit(page, '/panel/estudio');
    const correo = page.getByRole('region', { name: 'Contacto' }).getByLabel('Correo');
    if ((await correo.inputValue()) === SEED_SETTINGS.contacto.correo) return;
    await correo.fill(SEED_SETTINGS.contacto.correo);
    await save(page).click();
    await expect(save(page)).toBeHidden();
    await reload(page);
    await expect(correo).toHaveValue(SEED_SETTINGS.contacto.correo);
  });
});

test.describe('Equipo, con la dueña', () => {
  test.use({ storageState: DUENA });

  test('cambia el orden con las flechas y se queda guardado', async ({ page }, info) => {
    soloComputadora(info);
    await visit(page, '/panel/equipo');
    const rows = () => page.getByRole('region', { name: 'Orden en tu página' }).getByRole('listitem');
    await expect(rows().first()).toContainText('Ximena');
    await expect(rows().nth(1)).toContainText('Valeria');

    const saved1 = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/panel/equipo'));
    await page.getByRole('button', { name: 'Bajar a Ximena', exact: true }).click();
    await expect(page.getByText('Moviste a Ximena al lugar 2.')).toBeVisible();
    await saved1;
    await expect(rows().first()).toContainText('Valeria');
    // El foco sigue a la persona que se movió.
    await expect(page.getByRole('button', { name: 'Bajar a Ximena', exact: true })).toBeFocused();

    await reload(page);
    await expect(rows().first()).toContainText('Valeria');
    await expect(rows().nth(1)).toContainText('Ximena');
    // En la orilla de arriba la flecha para subir está apagada.
    await expect(page.getByRole('button', { name: 'Subir a Valeria', exact: true })).toBeDisabled();

    // Se deja como estaba.
    const saved = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/panel/equipo'));
    await page.getByRole('button', { name: 'Subir a Ximena', exact: true }).click();
    await saved;
    await expect(rows().first()).toContainText('Ximena');
  });

  test('agrega a alguien, la edita con la vista previa, le pone foto y la oculta', async ({ page, isMobile }, info) => {
    // Cada proyecto agrega a su propia persona: las dos corridas no chocan.
    const name = info.project.name === 'computadora' ? 'Renata Prueba' : 'Renata Teléfono';
    // En computadora Equipo abre una hoja (ver "Equipo: lista y orden"); la pantalla completa sigue en /nueva.
    await visit(page, '/panel/equipo/nueva');
    await expect(page.getByRole('heading', { name: 'Agregar al equipo', level: 1 })).toBeVisible();

    const preview = page.getByRole('complementary', { name: 'Vista previa' });
    await expect(preview).toContainText('Su nombre');
    await page.getByLabel('Nombre', { exact: true }).fill(name);
    await page.getByLabel('Certificación', { exact: true }).fill('Stott Pilates');
    await expect(preview).toContainText(name);
    await expect(preview).toContainText('Stott Pilates');
    await page.getByRole('button', { name: 'Agregar al equipo' }).click();
    await expect(page.getByText(`Listo, agregaste a ${name}. Se verá en tu página cuando publiques.`)).toBeVisible();
    await expect(page).toHaveURL(/\/panel\/equipo\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();

    // La ficha: la tarjeta cambia mientras escribe. En el celular se ve en la hoja "Ver su tarjeta".
    const openCard = async () => {
      if (!isMobile) return page.getByRole('complementary', { name: 'Su tarjeta en tu página' });
      await page.getByRole('button', { name: 'Ver su tarjeta' }).click();
      return page.getByRole('dialog', { name: 'Su tarjeta en tu página' });
    };
    const closeCard = async () => {
      if (isMobile) await page.getByRole('dialog', { name: 'Su tarjeta en tu página' }).getByRole('button', { name: 'Cerrar' }).click();
    };
    await page.getByLabel('Bio', { exact: true }).fill('Da clases suaves y con mucha paciencia.');
    let card = await openCard();
    await expect(card).toContainText('Da clases suaves y con mucha paciencia.');
    await closeCard();

    // Foto con recorte (en su hoja): se ve en la tarjeta antes de guardar, en 3:4.
    await uploadPhoto(page, VERTICAL);
    await expect(page.getByText('Listo, la foto se subió.')).toBeVisible();
    card = await openCard();
    await expect(card.locator('img')).toHaveAttribute('src', PHOTO_SRC);
    await expectPhotoShape(page, await card.locator('img').getAttribute('src'), 3 / 4);
    await closeCard();
    await expect(page.getByRole('button', { name: 'Cambiar foto' })).toBeVisible();

    // Se guarda con la barra.
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByText(SAVED_FOR_PUBLISH, { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Guardar cambios' })).toHaveCount(0);

    await reload(page);
    await expect(page.getByLabel('Bio', { exact: true })).toHaveValue('Da clases suaves y con mucha paciencia.');
    card = await openCard();
    await expect(card.locator('img')).toHaveAttribute('src', PHOTO_SRC);
    await closeCard();

    // "Mostrar en tu página": apagarlo la oculta al momento, y Deshacer la vuelve a mostrar.
    const show = page.getByRole('switch', { name: 'Mostrar en tu página' });
    await expect(show).toBeChecked();
    await show.click();
    // Nueva, sin publicar: la web no cambia (no dice «en unos minutos»).
    await expect(page.getByText(`Ocultaste a ${name}.`, { exact: true })).toBeVisible();
    await expect(show).not.toBeChecked();
    await expect(page.getByText('Oculta de tu página.')).toBeVisible();
    card = await openCard();
    await expect(card.getByText('No sale en tu página')).toBeVisible();
    await expect(card.getByText('Oculta', { exact: true })).toBeVisible();
    await closeCard();
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
    await expect(show).toBeChecked();
    await expect(page.getByText('Oculta de tu página.')).toHaveCount(0);

    // Otra vez oculta, para ver la marca en la lista.
    await expect(show).toBeEnabled();
    await show.click();
    await expect(show).not.toBeChecked();
    await expect(show).toBeEnabled();
    await visit(page, '/panel/equipo');
    const row = page.getByRole('region', { name: 'Orden en tu página' }).getByRole('listitem').filter({ hasText: name });
    await expect(row.getByText('Oculta', { exact: true })).toBeVisible();
    await expect(row.locator('img')).toHaveAttribute('src', PHOTO_SRC);
  });
});

test.describe('Equipo: lista y orden, con la dueña', () => {
  test.use({ storageState: DUENA });
  const rows = (page: Page) => page.getByRole('region', { name: 'Orden en tu página' }).getByRole('listitem');

  test('mover a Ximena hacia abajo y Deshacer deja el orden como estaba', async ({ page }, info) => {
    soloComputadora(info);
    await visit(page, '/panel/equipo');
    await expect(rows(page).first()).toContainText('Ximena');
    await expect(rows(page).nth(1)).toContainText('Valeria');
    const film = page.getByRole('region', { name: 'Así salen en tu página' }).getByRole('listitem');
    await expect(film.first()).toHaveText('Ximena');

    await page.getByRole('button', { name: 'Bajar a Ximena', exact: true }).click();
    await expect(rows(page).first()).toContainText('Valeria');
    // La tira de la página se reacomoda al momento.
    await expect(film.first()).toHaveText('Valeria');
    const toast = page.locator('[data-sonner-toast]').filter({ hasText: 'Moviste a Ximena al lugar 2.' });
    await toast.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
    await expect(rows(page).first()).toContainText('Ximena');

    await reload(page);
    await expect(rows(page).first()).toContainText('Ximena');
    await expect(rows(page).nth(1)).toContainText('Valeria');
  });

  test('Deshacer en cuanto se guardó, con la lista nueva todavía en camino, también guarda', async ({ page }, info) => {
    soloComputadora(info);
    await visit(page, '/panel/equipo');
    await expect(rows(page).first()).toContainText('Ximena');
    // Con el servidor lento, la respuesta del guardado llega antes que la lista nueva (vienen en el mismo envío):
    // aquí se parte justo después de la respuesta, y la lista espera hasta que se suelte.
    await page.evaluate(() => {
      const w = window as unknown as { soltar?: () => void };
      const real = window.fetch;
      window.fetch = async (...args) => {
        const res = await real(...args);
        if (w.soltar || args[1]?.method !== 'POST') return res;
        const bytes = new Uint8Array(await res.arrayBuffer());
        const text = new TextDecoder().decode(bytes);
        const answer = text.indexOf('\n1:{"ok":true');
        if (answer < 0) throw new Error('La respuesta del guardado ya no viene como se esperaba: revisar esta prueba.');
        const cut = new TextEncoder().encode(text.slice(0, text.indexOf('\n', answer + 1) + 1)).length;
        const body = new ReadableStream<Uint8Array>({
          start(stream) {
            stream.enqueue(bytes.slice(0, cut));
            w.soltar = () => {
              stream.enqueue(bytes.slice(cut));
              stream.close();
            };
          },
        });
        return new Response(body, { status: res.status, headers: res.headers });
      };
    });
    await page.getByRole('button', { name: 'Bajar a Ximena', exact: true }).click();
    await page.waitForFunction(() => 'soltar' in window);
    const toast = page.locator('[data-sonner-toast]').filter({ hasText: 'Moviste a Ximena al lugar 2.' });
    await toast.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
    await page.evaluate(() => (window as unknown as { soltar: () => void }).soltar());
    await expect(rows(page).first()).toContainText('Ximena');

    await reload(page);
    await expect(rows(page).first()).toContainText('Ximena');
    await expect(rows(page).nth(1)).toContainText('Valeria');
  });

  test('Agregar al equipo se abre en una hoja y lleva a su ficha', async ({ page }, info) => {
    soloComputadora(info);
    await visit(page, '/panel/equipo');
    await page.getByRole('button', { name: 'Agregar al equipo' }).click();
    const sheet = page.getByRole('dialog', { name: 'Agregar al equipo' });
    await expect(sheet).toBeVisible();
    // Sin nombre no se agrega y dice qué falta.
    await sheet.getByRole('button', { name: 'Agregar', exact: true }).click();
    await expect(sheet.getByText('Falta su nombre para agregarla.')).toBeVisible();
    await sheet.getByLabel('Nombre como sale en la página').fill('Sofía Hoja');
    await sheet.getByLabel('Certificación', { exact: true }).fill('Pilates Reformer');
    await sheet.getByRole('button', { name: 'Agregar', exact: true }).click();
    await expect(page.getByText('Listo, agregaste a Sofía Hoja. Se verá en tu página cuando publiques.')).toBeVisible();
    await expect(page).toHaveURL(/\/panel\/equipo\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { name: 'Sofía Hoja', level: 1 })).toBeVisible();
  });

  test('"Qué es en LÜMA" cambia la tarjeta, y Quitar del equipo se deshace', async ({ page }, info) => {
    soloComputadora(info);
    const name = 'Paula Quitar';
    await visit(page, '/panel/equipo');
    await page.getByRole('button', { name: 'Agregar al equipo' }).click();
    const sheet = page.getByRole('dialog', { name: 'Agregar al equipo' });
    await sheet.getByLabel('Nombre como sale en la página').fill(name);
    await sheet.getByRole('button', { name: 'Agregar', exact: true }).click();
    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
    const fichaUrl = page.url();

    // Una sola lista llena el rol de la tarjeta.
    const card = page.getByRole('complementary', { name: 'Su tarjeta en tu página' });
    await expect(card).toContainText('Instructora');
    await page.getByLabel('Qué es en LÜMA', { exact: true }).selectOption({ label: 'Co-Fundadora' });
    await expect(card).toContainText('Co-Fundadora');

    // Con cambios sin guardar, Quitar va apagado y dice por qué; no se pierde nada sin aviso.
    const quitar = page.getByRole('button', { name: 'Quitar del equipo' });
    await expect(quitar).toHaveAttribute('aria-disabled', 'true');
    await expect(quitar).toHaveAccessibleDescription('Guarda o descarta tus cambios para quitarla del equipo.');
    // Playwright no toca un botón apagado: se fuerza el clic para comprobar que no hace nada.
    await quitar.click({ force: true });
    await expect(page).toHaveURL(fichaUrl);
    await page.getByRole('button', { name: 'Descartar' }).click();
    await expect(card).toContainText('Instructora');
    await expect(quitar).not.toHaveAttribute('aria-disabled', 'true');

    // Sin cambios, Quitar es al momento, sin preguntar.
    await quitar.click();
    await expect(page.getByText(`Quitaste a ${name} del equipo.`, { exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\/panel\/equipo$/);
    await expect(rows(page).filter({ hasText: name })).toHaveCount(0);

    await page.locator('[data-sonner-toast]').filter({ hasText: `Quitaste a ${name}` }).getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText(`Listo, ${name} volvió al equipo.`, { exact: true })).toBeVisible();
    await reload(page);
    await expect(rows(page).filter({ hasText: name })).toHaveCount(1);

    // Volvió como estaba: Instructora. Se quita otra vez para no dejarla.
    await visit(page, fichaUrl);
    await expect(page.getByLabel('Qué es en LÜMA', { exact: true })).toHaveValue('instructora');
    await page.getByRole('button', { name: 'Quitar del equipo' }).click();
    await expect(page).toHaveURL(/\/panel\/equipo$/);
    await expect(rows(page).filter({ hasText: name })).toHaveCount(0);
    // Su ficha ya no se abre (la página de "no existe").
    const res = await page.goto(fichaUrl);
    expect(res?.status()).toBe(404);
    await expect(page.getByRole('heading', { name, level: 1 })).toHaveCount(0);
  });

  test('en el celular el orden se cambia en un modo aparte', async ({ page }, info) => {
    test.skip(info.project.name !== 'telefono', 'Solo en el celular.');
    await visit(page, '/panel/equipo');
    // Lista limpia: sin flechas hasta entrar al modo.
    await expect(page.getByRole('button', { name: 'Bajar a Ximena', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Cambiar el orden' }).click();
    await expect(page.getByRole('button', { name: 'Bajar a Ximena', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Mover a Ximena' })).toBeVisible();
    await page.getByRole('button', { name: 'Listo', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Bajar a Ximena', exact: true })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Agregar al equipo' })).toBeVisible();
  });
});

test.describe('Acomodar la foto, con la dueña', () => {
  test.use({ storageState: DUENA });

  type Area = { x: number; y: number; width: number; height: number };
  /** El recorte que devuelve el servidor al subir (/api/fotos) o al acomodar (/api/fotos/acomodar). */
  const cropFrom = async (res: Response) => ((await res.json()) as { ok: true; data: { crop: Area | null } }).data.crop;
  const photoResponse = (page: Page, path: string) => page.waitForResponse((r) => new URL(r.url()).pathname === path && r.request().method() === 'POST');
  const near = (a: Area | null, b: Area | null) => {
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    for (const k of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(a![k] - b![k]), `${k}: ${JSON.stringify(a)} y ${JSON.stringify(b)}`).toBeLessThanOrEqual(2);
  };

  test('en la ficha abre donde estaba, se mueve con el teclado, queda sin guardar y Deshacer vuelve a la de antes', async ({ page }, info) => {
    soloComputadora(info);
    const name = 'Inés Acomodar';
    await visit(page, '/panel/equipo');
    await page.getByRole('button', { name: 'Agregar al equipo' }).click();
    const add = page.getByRole('dialog', { name: 'Agregar al equipo' });
    await add.getByLabel('Nombre como sale en la página').fill(name);
    await add.getByRole('button', { name: 'Agregar', exact: true }).click();
    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();

    // Sin foto no hay nada que acomodar.
    await expect(page.getByRole('button', { name: 'Acomodar', exact: true })).toHaveCount(0);
    const uploaded = photoResponse(page, '/api/fotos');
    await uploadPhoto(page, VERTICAL);
    const uploadCrop = await cropFrom(await uploaded);
    await expect(page.getByText('Listo, la foto se subió.')).toBeVisible();
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByText(SAVED_FOR_PUBLISH, { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Guardar cambios' })).toHaveCount(0);
    const img = page.getByRole('complementary', { name: 'Su tarjeta en tu página' }).locator('img');
    await expect(img).toHaveAttribute('src', PHOTO_SRC);
    const saved = (await img.getAttribute('src'))!;

    const sheet = page.getByRole('dialog', { name: 'Acomodar la foto' });
    const toasts = page.locator('[data-sonner-toast]').filter({ hasText: 'Foto acomodada.' });

    // 1. Abre en el recorte de ahora: "Usar así" sin mover nada deja el mismo recorte.
    await page.getByRole('button', { name: 'Acomodar', exact: true }).click();
    await expect(sheet).toBeVisible();
    // Se subió con su original: no sale el aviso de las fotos de antes.
    await expect(sheet.getByText(/^Esta foto se subió antes de poder acomodarla/)).toHaveCount(0);
    await expect(sheet.getByText('Cargando tu foto…')).toHaveCount(0);
    let done = photoResponse(page, '/api/fotos/acomodar');
    await sheet.getByRole('button', { name: 'Usar así' }).click();
    const sameCrop = await cropFrom(await done);
    near(sameCrop, uploadCrop);
    await expect(sheet).toBeHidden();
    await expect(toasts).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeVisible();
    await expect(img).not.toHaveAttribute('src', saved);
    const first = (await img.getAttribute('src'))!;

    // 2. Acercar y mover con las flechas sí cambia el recorte. El aviso anterior se va: solo queda uno.
    await page.getByRole('button', { name: 'Acomodar', exact: true }).click();
    await expect(sheet).toBeVisible();
    await expect(sheet.getByText('Cargando tu foto…')).toHaveCount(0);
    // Ya abre con el zoom de la subida (1.5): se acerca más para que el recorte cambie de verdad.
    await sheet.getByLabel('Acercar la foto', { exact: true }).fill('2');
    await sheet.getByLabel('Recuadro de la foto: usa las flechas del teclado para moverla').focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    done = photoResponse(page, '/api/fotos/acomodar');
    await sheet.getByRole('button', { name: 'Usar así' }).click();
    const moved = (await cropFrom(await done))!;
    expect(moved.width).toBeLessThan(sameCrop!.width - 10);
    expect(moved.x).not.toBe(sameCrop!.x);
    await expect(sheet).toBeHidden();
    await expect(toasts).toHaveCount(1);
    await expect(img).not.toHaveAttribute('src', first);
    await expect(img).toHaveAttribute('src', PHOTO_SRC);
    await expectPhotoShape(page, await img.getAttribute('src'), 3 / 4);

    // 3. Deshacer vuelve a la foto de antes (la del paso 1), que sigue sin guardar.
    await toasts.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
    await expect(img).toHaveAttribute('src', first);
    await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeVisible();
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByText(SAVED_FOR_PUBLISH, { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Guardar cambios' })).toHaveCount(0);

    // Se quita del equipo para no dejarla.
    await page.getByRole('button', { name: 'Quitar del equipo' }).click();
    await expect(page).toHaveURL(/\/panel\/equipo$/);
  });
});

test.describe('Galería, con la dueña', () => {
  test.use({ storageState: DUENA });

  test('el acomodo de la web es el selector: cambia una foto, la describe y guarda con la barra', async ({ page }, info) => {
    // Cada proyecto usa su propio lugar: la computadora una cuadrada, el teléfono la grande.
    const desktop = info.project.name === 'computadora';
    const n = desktop ? 'Galería, arriba' : 'Galería, la grande';
    await visit(page, '/panel/galeria');
    const tile = page.getByRole('button', { name: new RegExp(`^${n}`) });
    await tile.click();
    await expect(tile).toHaveAttribute('aria-current', 'true');
    const slot = page.getByRole('region', { name: `${n} Inicio` });
    await uploadPhoto(slot, desktop ? HORIZONTAL : VERTICAL);
    await expect(page.getByText('Listo, la foto se subió.')).toBeVisible();
    await expect(slot.getByRole('button', { name: 'Cambiar foto' })).toBeVisible();
    // El acomodo ya la muestra en su marco; la foto va entera, con su propia forma.
    await expect(tile.locator('img')).toHaveAttribute('src', PHOTO_SRC);
    await expectPhotoShape(page, await tile.locator('img').getAttribute('src'), desktop ? ANCHA : ALTA, CHICA);

    // La descripción es opcional: vacía, se avisa y se ofrece una sugerencia.
    const alt = slot.getByLabel('Descripción', { exact: true });
    await alt.fill('');
    await expect(slot.getByText('Sin descripción, la foto se toma como decorativa.')).toBeVisible();
    await slot.getByRole('button', { name: /^Usar sugerencia/ }).click();
    await expect(alt).not.toHaveValue('');
    await expect(slot.getByText('Sin descripción, la foto se toma como decorativa.')).toHaveCount(0);
    await alt.fill('Reformers frente a la ventana del estudio');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByText(SAVED_FOR_PUBLISH, { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Guardar cambios' })).toHaveCount(0);

    await reload(page);
    await tile.click();
    const again = page.getByRole('region', { name: `${n} Inicio` });
    await expect(again.getByLabel('Descripción', { exact: true })).toHaveValue('Reformers frente a la ventana del estudio');
    await expect(tile.locator('img')).toHaveAttribute('src', PHOTO_SRC);
  });

  test('una portada: se mueve, se acerca y se aleja dentro de su marco', async ({ page }, info) => {
    // Cada proyecto usa su propia portada.
    const desktop = info.project.name === 'computadora';
    const pagina = desktop ? 'Clases' : 'Nosotras';
    await visit(page, '/panel/galeria');
    await page.getByRole('radio', { name: pagina, exact: true }).click();
    const slot = page.getByRole('region', { name: `Portada ${pagina}` });
    await slot.locator('input[type=file]').setInputFiles(HORIZONTAL);
    const hoja = page.getByRole('dialog', { name: 'Acomodar la foto' });
    await expect(hoja.getByText('deja lo importante al centro', { exact: false })).toBeVisible();
    // Abre alejada al máximo: no se puede alejar más, sí acercar.
    const acercar = hoja.getByRole('button', { name: 'Acercar', exact: true });
    const alejar = hoja.getByRole('button', { name: 'Alejar', exact: true });
    await expect(alejar).toBeDisabled();
    await acercar.click();
    await expect(alejar).toBeEnabled();
    await alejar.click();
    await expect(alejar).toBeDisabled();
    // Nada del celular aparte.
    await expect(hoja.getByRole('button', { name: 'Mover solo el celular' })).toHaveCount(0);
    for (let i = 0; i < 12; i++) await hoja.getByRole('button', { name: 'Mover abajo' }).click();
    await hoja.getByRole('button', { name: 'Usar así' }).click();
    await expect(page.getByText('Listo, la foto se subió.')).toBeVisible();
    await slot.getByLabel('Descripción', { exact: true }).fill('Clase en el estudio');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByText(SAVED_FOR_PUBLISH, { exact: true })).toBeVisible();

    await reload(page);
    await page.getByRole('radio', { name: pagina, exact: true }).click();
    const tile = page.getByRole('button', { name: /^Portada/ });
    const img = tile.locator('img');
    await expect(img).toHaveAttribute('src', PHOTO_SRC);
    // La foto va entera y el marco, con su forma y lo que se dejó a la vista (la bajó: se ve la parte de arriba).
    await expectPhotoShape(page, await img.getAttribute('src'), ANCHA, CHICA);
    const box = (await tile.boundingBox())!;
    expect(box.width / box.height).toBeCloseTo(16 / 7, 1);
    expect(await img.evaluate((i: HTMLImageElement) => parseFloat(i.style.objectPosition.split(' ')[1]))).toBeLessThan(40);
    // Acomodar abre como quedó y se puede volver a mover.
    await page.getByRole('button', { name: 'Acomodar Portada' }).click();
    await expect(hoja.getByRole('button', { name: 'Usar así' })).toBeEnabled();
    await hoja.getByRole('button', { name: 'Cancelar' }).click();
  });

  test('los marcos se ven como en la página: rectos los que van de lado a lado', async ({ page }) => {
    await visit(page, '/panel/galeria');
    const radius = (name: RegExp) => page.getByRole('button', { name }).evaluate((b) => getComputedStyle(b).borderTopLeftRadius);
    expect(await radius(/^Nuestra filosofía/)).toBe('0px');
    expect(await radius(/^Cierre/)).toBe('0px');
    expect(await radius(/^Nuestras clases/)).toBe('16px');
  });
});

test.describe('Ficha de una coach, con la dueña', () => {
  test.use({ storageState: DUENA });

  test('una bio de 190 letras dice cuánto sobra y no se guarda', async ({ page }) => {
    await visit(page, '/panel/equipo');
    await page.getByRole('link', { name: /Gaby/ }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: /Gaby/ })).toBeVisible();
    const bio = page.getByLabel('Bio', { exact: true });
    const before = await bio.inputValue();
    await bio.fill('x'.repeat(190));
    await expect(page.getByText('Te pasaste por 10')).toBeVisible();
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByText('El texto no cabe en la tarjeta. Quítale unas palabras: lo tachado es lo que sobra.')).toBeVisible();
    await expect(bio).toBeFocused();
    // No se mandó: los cambios siguen sin guardar. Descartar la deja como estaba.
    await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeVisible();
    await page.getByRole('button', { name: 'Descartar' }).click();
    await expect(bio).toHaveValue(before);
  });
});

test.describe('Usuarios, con la dueña', () => {
  test.use({ storageState: DUENA });

  test('agrega a una coach ligada a su ficha del equipo', async ({ page }, info) => {
    // Cada proyecto liga una ficha distinta, así las dos corridas no chocan.
    const ficha = info.project.name === 'computadora' ? 'Vero' : 'Mary Tere';
    const email = `ficha-${info.project.name}@prueba.mx`;
    const fichaSelect = page.getByLabel('¿Cuál es su ficha en el equipo?');
    await visit(page, '/panel/usuarios/nueva');
    await page.getByLabel('Nombre', { exact: true }).fill(`Coach ${ficha}`);
    await page.getByLabel('Correo', { exact: true }).fill(email);
    await page.getByRole('radio', { name: 'Coach', exact: true }).check();
    await fichaSelect.selectOption({ label: ficha });
    await page.getByRole('button', { name: 'Mandar invitación' }).click();

    await expect(page.getByRole('heading', { name: `Coach ${ficha}`, level: 1 })).toBeVisible();
    await expect(fichaSelect.locator('option:checked')).toHaveText(ficha);

    // La ficha dice a qué cuenta está ligada.
    await visit(page, '/panel/equipo');
    await page.getByRole('region', { name: 'Orden en tu página' }).getByRole('link', { name: new RegExp(`^${ficha}`) }).click();
    await expect(page.getByText(`Ligada a la cuenta de Coach ${ficha} (${email}).`, { exact: false })).toBeVisible();
  });
});

test.describe('Ver como, con la dueña', () => {
  test.use({ storageState: DUENA });

  test('mira el panel como la coach sin poder guardar ni subir fotos', async ({ page }, info) => {
    // La cookie de "Ver como" es de cada pestaña de prueba, pero basta con un tamaño de pantalla.
    soloComputadora(info);
    await visit(page, '/panel/usuarios');
    await page.getByRole('link', { name: /Coach Prueba/ }).click();
    await expect(page.getByRole('heading', { name: 'Coach Prueba', level: 1 })).toBeVisible();
    const memberUrl = page.url();
    await page.getByRole('button', { name: 'Ver el panel como Coach Prueba' }).click();

    await expect(page).toHaveURL(/\/panel$/);
    const banner = page.getByRole('region', { name: 'Ver como' });
    await expect(banner).toContainText('Estás viendo el panel como Coach Prueba. Solo puedes mirar; nada de lo que toques se guarda.');
    // El menú es el de la coach.
    const menu = page.getByRole('navigation', { name: 'Menú principal' });
    await expect(menu.getByRole('link', { name: 'Mi perfil' })).toBeVisible();
    // Lo que la coach no puede abrir ya no aparece en el menú.
    await expect(menu.getByRole('link', { name: 'Ajustes' })).toHaveCount(0);

    await menu.getByRole('link', { name: 'Mi perfil' }).click();
    await expect(page.getByRole('heading', { name: 'Así te ven en LÜMA', level: 1 })).toBeVisible();

    // Subir una foto se rechaza y no queda como propuesta.
    await uploadPhoto(page, VERTICAL);
    // El rechazo se avisa dentro de la hoja "Acomodar la foto", que sigue abierta para reintentar o cancelar.
    await expect(page.getByRole('dialog', { name: 'Acomodar la foto' }).getByRole('alert')).toHaveText(VIEW_AS_BLOCKED);
    await expect(page.getByRole('region', { name: 'Cómo quedaría' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Dejar mi foto actual' })).toHaveCount(0);

    // Guardar también se rechaza.
    await reload(page);
    await page.getByLabel('Tu presentación', { exact: true }).fill('Esto no se debe guardar.');
    await page.getByRole('button', { name: 'Mandar a revisión' }).click();
    await expect(page.getByRole('region', { name: 'Cambios sin guardar' }).getByText(VIEW_AS_BLOCKED)).toBeVisible();
    await expect(page.getByText('En revisión')).toHaveCount(0);

    await banner.getByRole('button', { name: 'Salir de esta vista' }).click();
    await expect(page).toHaveURL(memberUrl);
    await expect(page.getByRole('region', { name: 'Ver como' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Coach Prueba', level: 1 })).toBeVisible();

    // Ya en su cuenta: no quedó ninguna solicitud de la coach.
    await visit(page, '/panel/equipo');
    await expect(page.getByText('No hay solicitudes.', { exact: false })).toBeVisible();
    await expect(page.getByRole('link', { name: /Gaby pidió/ })).toHaveCount(0);
  });
});

test.describe('con la coach', () => {
  test.use({ storageState: COACH });

  test('no entra a Estudio, Galería ni Usuarios', async ({ page }) => {
    for (const path of ['/panel/estudio', '/panel/galeria', '/panel/usuarios']) {
      await visit(page, path);
      await expect(page.getByRole('heading', { name: 'Esta parte la lleva gerencia' })).toBeVisible();
    }
  });

  test('el menú solo le ofrece lo que puede abrir', async ({ page, isMobile }) => {
    await visit(page, '/panel');
    if (isMobile) {
      // En el teléfono: Inicio, Mi perfil y Cuenta; no hay «Más».
      const bar = page.getByRole('navigation', { name: 'Secciones' });
      await expect(bar.getByRole('link')).toHaveText(['Inicio', 'Mi perfil', 'Cuenta']);
      await expect(page.getByRole('button', { name: 'Más' })).toHaveCount(0);
      await bar.getByRole('link', { name: 'Mi perfil' }).click();
      await expect(page.getByRole('heading', { name: 'Así te ven en LÜMA', level: 1 })).toBeVisible();
    } else {
      // En computadora tampoco: lo que no puede abrir no aparece.
      const menu = page.getByRole('navigation', { name: 'Menú principal' });
      await expect(menu.getByRole('link')).toHaveText(['Inicio', 'Mi perfil', 'Cuenta']);
      for (const name of ['Estudio', 'Equipo', 'Galería', 'Usuarios']) {
        await expect(menu.getByText(name, { exact: true })).toHaveCount(0);
      }
    }
  });

  test('la presentación se puede pasar de 180 letras, pero no se manda hasta acortarla', async ({ page }) => {
    await visit(page, '/panel/mi-perfil');
    const bio = page.getByLabel('Tu presentación', { exact: true });
    await bio.fill('x'.repeat(178));
    await expect(page.getByText('178 de 180')).toBeVisible();
    await bio.pressSequentially('xxyyy');
    await expect(bio).toHaveValue('x'.repeat(180) + 'yyy');
    await expect(page.getByText('Te pasaste por 3')).toBeVisible();
    await expect(page.locator('del')).toHaveText('yyy');
    await expect(page.getByText('Tu texto no cabe todavía')).toBeVisible();
    await page.getByRole('button', { name: 'Mandar a revisión' }).click();
    await expect(page.getByText('No cabe en la tarjeta. Quítale unas palabras para poder mandarla.')).toBeVisible();
    await expect(bio).toBeFocused();
    await bio.press('Backspace');
    await bio.press('Backspace');
    await bio.press('Backspace');
    await expect(page.getByText('180 de 180')).toBeVisible();
    await expect(page.getByText('No cabe en la tarjeta. Quítale unas palabras para poder mandarla.')).toHaveCount(0);
    // Descartar la deja como estaba.
    await page.getByRole('button', { name: 'Descartar' }).click();
    await expect(page.getByText('Descartaste tus cambios.')).toBeVisible();
    await expect(bio).not.toHaveValue('x'.repeat(180));
  });

  test('sube una foto nueva y puede dejar la que ya tiene', async ({ page, isMobile }) => {
    // Su tarjeta: a la derecha en computadora; en el teléfono, en una hoja con "Ver mi tarjeta".
    async function card(look: (c: Locator) => Promise<void>) {
      if (!isMobile) return look(page.getByRole('region', { name: 'Tu tarjeta', exact: true }));
      await page.getByRole('button', { name: 'Ver mi tarjeta' }).click();
      const sheet = page.getByRole('dialog', { name: 'Tu tarjeta' });
      await look(sheet);
      await page.keyboard.press('Escape');
      await expect(sheet).toHaveCount(0);
    }
    await visit(page, '/panel/mi-perfil');
    let current: string | null = null;
    await card(async (c) => {
      await expect(c.getByText('En vivo')).toBeVisible();
      current = await c.locator('img').getAttribute('src');
      expect(current).toMatch(PHOTO_SRC);
      await expect(c.getByRole('radio', { name: 'Como quedaría' })).toHaveCount(0);
    });

    await uploadPhoto(page, VERTICAL);
    await expect(page.getByText('Listo, la foto se subió.')).toBeVisible();
    await card(async (c) => {
      await expect(c.getByRole('radio', { name: 'Como quedaría' })).toBeChecked();
      await expect(c.locator('img')).toHaveAttribute('src', PHOTO_SRC);
      await expect(c.locator('img')).not.toHaveAttribute('src', current!);
    });
    await expect(page.getByRole('button', { name: 'Mandar a revisión' })).toBeVisible();

    await page.getByRole('button', { name: 'Dejar mi foto actual' }).click();
    await expect(page.getByRole('button', { name: 'Dejar mi foto actual' })).toHaveCount(0);
    // El foco vuelve al botón de la foto.
    await expect(page.getByRole('button', { name: 'Cambiar foto' })).toBeFocused();
    await expect(page.getByRole('button', { name: 'Mandar a revisión' })).toHaveCount(0);
    await card(async (c) => {
      await expect(c.getByText('En vivo')).toBeVisible();
      await expect(c.locator('img')).toHaveAttribute('src', current!);
    });
  });
});

test.describe('Buscador, con la dueña', () => {
  test.use({ storageState: DUENA });

  test('Ctrl K lleva a la ficha de una coach', async ({ page }, info) => {
    // El buscador es solo de computadora: en el teléfono no existe.
    test.skip(info.project.name !== 'computadora', 'El buscador con Ctrl K es solo de computadora.');
    await visit(page, '/panel');
    // Al cerrar con Esc, el foco vuelve al botón del menú.
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('combobox', { name: 'Buscar' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: /^Buscar/ })).toBeFocused();
    await page.keyboard.press('Control+k');
    await page.getByRole('combobox', { name: 'Buscar' }).fill('gaby');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: /Gaby/ })).toBeVisible();
  });
});

test.describe('Barra de guardar, con la dueña', () => {
  test.use({ storageState: DUENA });

  test('con cambios sin guardar no se sale de la pantalla', async ({ page }, info) => {
    soloComputadora(info);
    await visit(page, '/panel/estudio');
    await page.getByLabel('Teléfono').fill('+52 998 000 2222');
    await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeVisible();
    await page.getByRole('navigation', { name: 'Menú principal' }).getByRole('link', { name: 'Ajustes' }).click();
    await expect(page).toHaveURL(/\/panel\/estudio$/);
    await expect(page.getByText('Guarda o descarta antes de salir')).toBeVisible();
    await page.getByRole('button', { name: 'Descartar' }).click();
    await page.getByRole('navigation', { name: 'Menú principal' }).getByRole('link', { name: 'Ajustes' }).click();
    await expect(page).toHaveURL(/\/panel\/ajustes$/);
  });
});

// Descartar es igual en todas las pantallas: avisa con Deshacer, y Deshacer devuelve lo escrito sin guardarlo.
test.describe('Descartar y Deshacer', () => {
  const undoOf = (p: Page) => p.locator('[data-sonner-toast]').filter({ hasText: 'Descartaste tus cambios.' }).getByRole('button', { name: 'Deshacer' });

  test.describe('con la dueña', () => {
    test.use({ storageState: DUENA });

    test('en la ficha, Deshacer devuelve lo escrito con la barra de guardar', async ({ page }) => {
      await visit(page, '/panel/equipo');
      await page.getByRole('region', { name: 'Orden en tu página' }).getByRole('link', { name: /^Gaby/ }).first().click();
      await expect(page.getByRole('heading', { level: 1, name: /Gaby/ })).toBeVisible();
      const bio = page.getByLabel('Bio', { exact: true });
      const before = await bio.inputValue();
      const written = `Prueba de descartar ${Date.now()}`;
      await bio.fill(written);
      await page.getByRole('button', { name: 'Descartar' }).click();
      await expect(page.getByText('Descartaste tus cambios.', { exact: true })).toBeVisible();
      await expect(bio).toHaveValue(before);
      await expect(page.getByRole('button', { name: 'Guardar cambios' })).toHaveCount(0);
      await undoOf(page).click();
      await expect(page.getByText('Listo, volvieron tus cambios.', { exact: true })).toBeVisible();
      await expect(bio).toHaveValue(written);
      await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeVisible();
      // No se guardó nada: se deja como estaba.
      await page.getByRole('button', { name: 'Descartar' }).click();
      await expect(bio).toHaveValue(before);
    });

    test('en la galería, Deshacer devuelve lo escrito con la barra de guardar', async ({ page }) => {
      // La foto 3 (cuadrada) puede estar vacía: se le sube una sin guardar, así hay descripción y no queda nada cambiado.
      await visit(page, '/panel/galeria');
      await page.getByRole('button', { name: /^Galería, abajo/ }).click();
      const slot = page.getByRole('region', { name: 'Galería, abajo Inicio' });
      await uploadPhoto(slot, HORIZONTAL);
      await expect(page.getByText('Listo, la foto se subió.')).toBeVisible();
      const alt = slot.getByLabel('Descripción', { exact: true });
      const written = `Prueba de descartar ${Date.now()}`;
      await alt.fill(written);
      await page.getByRole('button', { name: 'Descartar' }).click();
      await expect(page.getByText('Descartaste tus cambios.', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Guardar cambios' })).toHaveCount(0);
      await undoOf(page).click();
      await expect(page.getByText('Listo, volvieron tus cambios.', { exact: true })).toBeVisible();
      await expect(alt).toHaveValue(written);
      await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeVisible();
      // No se guardó nada: se deja como estaba.
      await page.getByRole('button', { name: 'Descartar' }).click();
      await expect(page.getByRole('button', { name: 'Guardar cambios' })).toHaveCount(0);
    });
  });

  test.describe('con la coach', () => {
    test.use({ storageState: COACH });

    test('en Mi perfil, Deshacer devuelve lo escrito con la barra de mandar', async ({ page }) => {
      await visit(page, '/panel/mi-perfil');
      const bio = page.getByLabel('Tu presentación', { exact: true });
      const before = await bio.inputValue();
      const written = `Prueba de descartar ${Date.now()}`;
      await bio.fill(written);
      const send = page.getByRole('button', { name: /^Mandar (a revisión|corrección)$/ });
      await expect(send).toBeVisible();
      await page.getByRole('button', { name: 'Descartar' }).click();
      await expect(page.getByText('Descartaste tus cambios.', { exact: true })).toBeVisible();
      await expect(bio).toHaveValue(before);
      await expect(send).toHaveCount(0);
      await undoOf(page).click();
      await expect(page.getByText('Listo, volvieron tus cambios.', { exact: true })).toBeVisible();
      await expect(bio).toHaveValue(written);
      await expect(send).toBeVisible();
      await page.getByRole('button', { name: 'Descartar' }).click();
      await expect(bio).toHaveValue(before);
    });
  });
});

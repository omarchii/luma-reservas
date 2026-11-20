import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { COACH, DUENA, HORIZONTAL, PHOTO_SRC, VERTICAL, expectPhotoShape, reload, uploadPhoto, visit } from './helpers';

const VIEW_AS_BLOCKED = 'Estás usando "Ver como". Vuelve a tu cuenta para hacer cambios.';

// Los dos proyectos (computadora y teléfono) usan la misma base. Lo que cambia datos que la otra
// corrida también ve (el contacto, el orden del equipo, Ver como) se prueba solo en computadora. Lo
// demás usa datos propios de cada proyecto (otra persona del equipo, otro espacio de la galería).
function soloComputadora(info: TestInfo) {
  test.skip(info.project.name !== 'computadora', 'Cambia datos que comparten los dos proyectos: solo en computadora.');
}

test.describe('Datos del estudio, con la dueña', () => {
  test.use({ storageState: DUENA });

  test('guarda el contacto y al WhatsApp le pone el 52', async ({ page }, info) => {
    soloComputadora(info);
    await visit(page, '/panel/estudio');
    const contacto = page.getByRole('region', { name: 'Contacto' });
    await contacto.getByLabel('Teléfono').fill('+52 998 000 1111');
    await contacto.getByLabel('WhatsApp').fill('998 000 1111');
    await expect(contacto.getByText('Tienes cambios sin guardar.')).toBeVisible();
    await contacto.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Guardado', { exact: true })).toBeVisible();
    await expect(contacto.getByLabel('WhatsApp')).toHaveValue('529980001111');
    await expect(contacto.getByText('Tienes cambios sin guardar.')).toHaveCount(0);

    await reload(page);
    const again = page.getByRole('region', { name: 'Contacto' });
    await expect(again.getByLabel('Teléfono')).toHaveValue('+52 998 000 1111');
    await expect(again.getByLabel('WhatsApp')).toHaveValue('529980001111');
  });

  test('si otra pestaña guardó antes: Ver lo nuevo y Guardar lo mío', async ({ page }, info) => {
    soloComputadora(info);
    const other = await page.context().newPage();
    await visit(page, '/panel/estudio');
    await visit(other, '/panel/estudio');
    const mail = (p: Page) => p.getByRole('region', { name: 'Contacto' }).getByLabel('Correo');
    const save = (p: Page) => p.getByRole('region', { name: 'Contacto' }).getByRole('button', { name: 'Guardar' });
    const conflict = (p: Page) => p.getByRole('alert').filter({ hasText: 'Alguien más cambió esto hace un momento.' });

    await mail(page).fill('primera@prueba.mx');
    await save(page).click();
    await expect(page.getByText('Guardado', { exact: true })).toBeVisible();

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
    await expect(save(page)).toBeDisabled();
    await mail(other).fill('segunda@prueba.mx');
    await save(other).click();
    await expect(conflict(other)).toBeVisible();
    await other.getByRole('button', { name: 'Guardar lo mío' }).click();
    await expect(conflict(other)).toHaveCount(0);
    await expect(save(other)).toBeDisabled();

    await reload(page);
    await expect(mail(page)).toHaveValue('segunda@prueba.mx');
  });

  test('pregunta antes de salir con cambios sin guardar', async ({ page }) => {
    // No guarda nada: corre en los dos tamaños. En el teléfono el enlace es el de la barra flotante.
    await visit(page, '/panel/estudio');
    const direccion = page.getByRole('region', { name: 'Dirección' }).getByLabel('Dirección');
    const before = await direccion.inputValue();
    await direccion.fill(`${before} (borrador)`);

    const menu = page.getByRole('navigation', { name: test.info().project.name === 'computadora' ? 'Menú principal' : 'Secciones' });
    let asked = '';
    page.once('dialog', (d) => {
      asked = d.message();
      void d.dismiss();
    });
    // Equipo y no Inicio: en desarrollo, el botón de Next.js tapa la esquina de abajo a la izquierda del teléfono.
    await menu.getByRole('link', { name: /^Equipo/ }).click();
    await expect.poll(() => asked).toBe('Tienes cambios sin guardar. ¿Salir de todos modos?');
    await expect(page).toHaveURL(/\/panel\/estudio$/);
    await expect(direccion).toHaveValue(`${before} (borrador)`);

    page.once('dialog', (d) => void d.accept());
    await menu.getByRole('link', { name: /^Equipo/ }).click();
    await expect(page).toHaveURL(/\/panel\/equipo$/);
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

    await page.getByRole('button', { name: 'Bajar a Ximena', exact: true }).click();
    await expect(page.getByText('Orden guardado')).toBeVisible();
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
    await visit(page, '/panel/equipo');
    await page.getByRole('link', { name: 'Agregar al equipo' }).click();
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
    await expect(page.getByText('Guardado. Saldrá en tu página cuando publiques.', { exact: true })).toBeVisible();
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
    await expect(page.getByText(`Ocultaste a ${name}. No saldrá en tu página cuando publiques.`)).toBeVisible();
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
    await expect(row.getByText('Oculta de la página')).toBeVisible();
    await expect(row.locator('img')).toHaveAttribute('src', PHOTO_SRC);
  });
});

test.describe('Galería, con la dueña', () => {
  test.use({ storageState: DUENA });

  test('el acomodo de la web es el selector: cambia una foto, la describe y guarda con la barra', async ({ page }, info) => {
    // Cada proyecto usa su propio espacio: la computadora la foto cuadrada 2, el teléfono la vertical 1.
    const desktop = info.project.name === 'computadora';
    const n = desktop ? 2 : 1;
    const aspect = desktop ? 1 : 3 / 4;
    await visit(page, '/panel/galeria');
    const tile = page.getByRole('button', { name: new RegExp(`^Foto ${n},`) });
    await tile.click();
    await expect(tile).toHaveAttribute('aria-pressed', 'true');
    const slot = page.getByRole('region', { name: new RegExp(`^Foto ${n} `) });
    await uploadPhoto(slot, desktop ? HORIZONTAL : VERTICAL);
    await expect(page.getByText('Listo, la foto se subió.')).toBeVisible();
    await expect(slot.getByRole('button', { name: 'Cambiar foto' })).toBeVisible();
    // El acomodo ya la muestra, con la forma de su espacio.
    await expect(tile.locator('img')).toHaveAttribute('src', PHOTO_SRC);
    await expectPhotoShape(page, await tile.locator('img').getAttribute('src'), aspect);

    // La descripción es opcional: vacía, se avisa y se ofrece una sugerencia.
    const alt = slot.getByLabel('Descripción', { exact: true });
    await alt.fill('');
    await expect(slot.getByText('Sin descripción, la foto se toma como decorativa.')).toBeVisible();
    await slot.getByRole('button', { name: /^Usar sugerencia/ }).click();
    await expect(alt).not.toHaveValue('');
    await expect(slot.getByText('Sin descripción, la foto se toma como decorativa.')).toHaveCount(0);
    await alt.fill('Reformers frente a la ventana del estudio');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByText('Guardado. Saldrá en tu página cuando publiques.', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Guardar cambios' })).toHaveCount(0);

    await reload(page);
    await page.getByRole('button', { name: new RegExp(`^Foto ${n},`) }).click();
    const again = page.getByRole('region', { name: new RegExp(`^Foto ${n} `) });
    await expect(again.getByLabel('Descripción', { exact: true })).toHaveValue('Reformers frente a la ventana del estudio');
    await expect(page.getByRole('button', { name: new RegExp(`^Foto ${n},`) }).locator('img')).toHaveAttribute('src', PHOTO_SRC);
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
    await page.getByRole('button', { name: 'Agregar y mandar invitación' }).click();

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

  test('mira el sistema como la coach sin poder guardar ni subir fotos', async ({ page }, info) => {
    // La cookie de "Ver como" es de cada pestaña de prueba, pero basta con un tamaño de pantalla.
    soloComputadora(info);
    await visit(page, '/panel/usuarios');
    await page.getByRole('link', { name: /Coach Prueba/ }).click();
    await expect(page.getByRole('heading', { name: 'Coach Prueba', level: 1 })).toBeVisible();
    const memberUrl = page.url();
    await page.getByRole('button', { name: 'Ver el sistema como Coach Prueba' }).click();

    await expect(page).toHaveURL(/\/panel$/);
    const banner = page.getByRole('region', { name: 'Ver como' });
    await expect(banner).toContainText('Estás viendo el sistema como Coach Prueba. En este modo no se guarda nada.');
    // El menú es el de la coach.
    const menu = page.getByRole('navigation', { name: 'Menú principal' });
    await expect(menu.getByRole('link', { name: 'Mi perfil' })).toBeVisible();
    // Lo que la coach no puede abrir ya no aparece en el menú.
    await expect(menu.getByRole('link', { name: 'Usuarios' })).toHaveCount(0);

    await menu.getByRole('link', { name: 'Mi perfil' }).click();
    await expect(page.getByRole('heading', { name: 'Mi perfil', level: 1 })).toBeVisible();

    // Subir una foto se rechaza en el mismo selector, y no queda como propuesta.
    await uploadPhoto(page, VERTICAL);
    await expect(page.getByRole('group', { name: 'Foto', exact: true }).getByRole('alert')).toHaveText(VIEW_AS_BLOCKED);
    await expect(page.getByRole('region', { name: 'Cómo quedaría' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Dejar mi foto actual' })).toHaveCount(0);

    // Guardar también se rechaza.
    await reload(page);
    await page.getByLabel('Bio', { exact: true }).fill('Esto no se debe guardar.');
    await page.getByRole('button', { name: 'Enviar para revisión' }).click();
    await expect(page.getByRole('alert').filter({ hasText: VIEW_AS_BLOCKED })).toBeVisible();
    await expect(page.getByText('En revisión')).toHaveCount(0);

    await banner.getByRole('button', { name: 'Volver a mi cuenta' }).click();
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
      await expect(page.getByRole('heading', { name: 'No tienes acceso a esta sección' })).toBeVisible();
    }
  });

  test('el menú solo le ofrece lo que puede abrir', async ({ page, isMobile }) => {
    await visit(page, '/panel');
    if (isMobile) {
      // En el teléfono: Inicio, Mi perfil, Avisos y Mi cuenta; todo cabe, así que no hay "Más".
      const bar = page.getByRole('navigation', { name: 'Secciones' });
      await expect(bar.getByRole('link')).toHaveText(['Inicio', 'Mi perfil', 'Avisos', 'Mi cuenta']);
      await expect(bar.getByRole('button', { name: /^Más/ })).toHaveCount(0);
      await bar.getByRole('link', { name: 'Mi perfil' }).click();
      await expect(page.getByRole('heading', { name: 'Mi perfil', level: 1 })).toBeVisible();
    } else {
      // En computadora tampoco: lo que no puede abrir no aparece. Avisos puede traer su número.
      const menu = page.getByRole('navigation', { name: 'Menú principal' });
      await expect(menu.getByRole('link')).toHaveText(['Inicio', 'Mi perfil', /^Avisos/, 'Mi cuenta']);
      for (const name of ['Estudio', 'Equipo', 'Galería', 'Usuarios']) {
        await expect(menu.getByText(name, { exact: true })).toHaveCount(0);
      }
    }
  });

  test('la bio se puede pasar de 180 letras, pero no se envía hasta acortarla', async ({ page }) => {
    await visit(page, '/panel/mi-perfil');
    const bio = page.getByLabel('Bio', { exact: true });
    await bio.fill('x'.repeat(178));
    await expect(page.getByText('178 de 180')).toBeVisible();
    await bio.pressSequentially('xxyyy');
    await expect(bio).toHaveValue('x'.repeat(180) + 'yyy');
    await expect(page.getByText('Te pasaste por 3')).toBeVisible();
    await expect(page.locator('del')).toHaveText('yyy');
    await page.getByRole('button', { name: 'Enviar para revisión' }).click();
    await expect(page.getByText('Acórtalo para que quepa en tu página.')).toBeVisible();
    await expect(bio).toBeFocused();
    await bio.press('Backspace');
    await bio.press('Backspace');
    await bio.press('Backspace');
    await expect(page.getByText('180 de 180')).toBeVisible();
    await expect(page.getByText('Acórtalo para que quepa en tu página.')).toHaveCount(0);
  });

  test('sube una foto nueva y puede dejar la que ya tiene', async ({ page }) => {
    await visit(page, '/panel/mi-perfil');
    const now = page.getByRole('region', { name: 'Así te ven hoy en tu página' });
    const current = await now.locator('img').getAttribute('src');
    expect(current).toMatch(PHOTO_SRC);
    await expect(page.getByRole('region', { name: 'Cómo quedaría' })).toHaveCount(0);

    await uploadPhoto(page, VERTICAL);
    await expect(page.getByText('Listo, la foto se subió.')).toBeVisible();
    const after = page.getByRole('region', { name: 'Cómo quedaría' });
    await expect(after.locator('img')).toHaveAttribute('src', PHOTO_SRC);
    await expect(after.locator('img')).not.toHaveAttribute('src', current!);
    await expect(page.getByRole('button', { name: 'Enviar para revisión' })).toBeEnabled();

    await page.getByRole('button', { name: 'Dejar mi foto actual' }).click();
    await expect(page.getByRole('button', { name: 'Dejar mi foto actual' })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Cómo quedaría' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Enviar para revisión' })).toBeDisabled();
    // El foco vuelve al botón de la foto.
    await expect(page.getByRole('button', { name: 'Cambiar foto' })).toBeFocused();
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
    await expect(page.getByRole('button', { name: /Buscar o ir a/ })).toBeFocused();
    await page.keyboard.press('Control+k');
    await page.getByRole('combobox', { name: 'Buscar' }).fill('gaby');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: /Gaby/ })).toBeVisible();
  });
});

test.describe('Barra de guardar, con la dueña', () => {
  test.use({ storageState: DUENA });

  // Se activa con la tarea 19: hasta entonces Datos del estudio guarda por tarjeta y no registra la barra.
  test.fixme('con cambios sin guardar no se sale de la pantalla', async ({ page }, info) => {
    soloComputadora(info);
    await visit(page, '/panel/estudio');
    await page.getByLabel('Teléfono').fill('+52 998 000 2222');
    await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeVisible();
    await page.getByRole('link', { name: 'Equipo' }).first().click();
    await expect(page).toHaveURL(/\/panel\/estudio$/);
    await expect(page.getByText('Guarda o descarta antes de salir')).toBeVisible();
    await page.getByRole('button', { name: 'Descartar' }).click();
    await page.getByRole('link', { name: 'Equipo' }).first().click();
    await expect(page).toHaveURL(/\/panel\/equipo$/);
  });
});

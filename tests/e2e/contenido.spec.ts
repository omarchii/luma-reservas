import { expect, test, type Locator, type Page, type Response, type TestInfo } from '@playwright/test';
import { ALTA, ANCHA, CHICA, COACH, DUENA, HORIZONTAL, PHOTO_SRC, VERTICAL, expectPhotoShape, reload, uploadPhoto, visit } from './helpers';
import { SALE_AL_PUBLICAR } from '../../src/components/publish/listo-publicar';
import { SEED_SETTINGS } from '../../src/lib/content/seed-data';

const VIEW_AS_BLOCKED = 'Estás usando "Ver como". Vuelve a tu cuenta para hacer cambios.';
/** El «Listo» de lo que se guarda y sale en la página al publicar (con el botón «Publicar», que lleva a Publicar). */
const LISTO = `Listo. ${SALE_AL_PUBLICAR}`;
const listoDe = (p: Page) => p.getByText(LISTO, { exact: true });

// Los dos proyectos (computadora y teléfono) usan la misma base. Lo que cambia datos que la otra
// corrida también ve (el contacto, el orden del equipo, Ver como) se prueba solo en computadora. Lo
// demás usa datos propios de cada proyecto (otra persona del equipo, otro espacio de la galería).
function soloComputadora(info: TestInfo) {
  test.skip(info.project.name !== 'computadora', 'Cambia datos que comparten los dos proyectos: solo en computadora.');
}

test.describe('Datos del estudio, con la dueña', () => {
  test.use({ storageState: DUENA });

  // Cada tarjeta de Estudio se cambia en su hoja: «Cambiar contacto» abre la hoja «Contacto», con «Guardar» al final.
  const hoja = (p: Page, nombre: string) => p.getByRole('dialog', { name: nombre });
  async function abrir(p: Page, tarjeta: string) {
    await p.getByRole('button', { name: `Cambiar ${tarjeta.toLowerCase()}` }).click();
    await expect(hoja(p, tarjeta)).toBeVisible();
    return hoja(p, tarjeta);
  }
  const tarjeta = (p: Page, nombre: string) => p.getByRole('region', { name: nombre });

  test('teléfono y WhatsApp: un solo formato, y pueden ser distintos', async ({ page }, info) => {
    soloComputadora(info);
    await visit(page, '/panel/estudio');
    const contacto = await abrir(page, 'Contacto');
    await contacto.getByLabel('Teléfono').fill('+52 998 000 1111');
    // Traen el mismo número: el WhatsApp lo sigue hasta que se separan.
    const same = contacto.getByRole('switch', { name: 'WhatsApp es el mismo número' });
    await expect(same).toBeChecked();
    await same.click();
    await contacto.getByLabel('WhatsApp', { exact: true }).fill('9980003333999');
    await expect(contacto.getByLabel('WhatsApp', { exact: true })).toHaveValue('998 000 3333');
    await contacto.getByRole('button', { name: 'Guardar' }).click();
    await expect(listoDe(page)).toBeVisible();
    await expect(contacto).toBeHidden();
    await expect(tarjeta(page, 'Contacto')).toContainText('+52 998 000 3333');

    await reload(page);
    const again = await abrir(page, 'Contacto');
    await expect(again.getByLabel('Teléfono')).toHaveValue('998 000 1111');
    await expect(again.getByLabel('WhatsApp', { exact: true })).toHaveValue('998 000 3333');
    // Se juntan otra vez (las demás pruebas cambian solo el teléfono).
    await again.getByRole('switch', { name: 'WhatsApp es el mismo número' }).click();
    await again.getByRole('button', { name: 'Guardar' }).click();
    await expect(listoDe(page)).toBeVisible();
    await expect(again).toBeHidden();
  });

  test('cambia el teléfono y el Instagram, cada uno en su hoja', async ({ page }, info) => {
    soloComputadora(info);
    const stamp = String(Date.now()).slice(-7);
    const telefono = `+52 998 ${stamp.slice(0, 3)} ${stamp.slice(3)}`;
    await visit(page, '/panel/estudio');
    const contacto = await abrir(page, 'Contacto');
    await contacto.getByLabel('Teléfono').fill(telefono);
    await contacto.getByRole('button', { name: 'Guardar' }).click();
    await expect(listoDe(page)).toBeVisible();
    await expect(contacto).toBeHidden();
    const redes = await abrir(page, 'Redes');
    await redes.getByLabel('Instagram').fill(`https://instagram.com/luma${stamp}`);
    await redes.getByRole('button', { name: 'Guardar' }).click();
    await expect(redes).toBeHidden();
    // La tarjeta dice lo guardado: el usuario de Instagram sin el enlace.
    await expect(tarjeta(page, 'Redes')).toContainText(`@luma${stamp}`);

    await reload(page);
    await expect(tarjeta(page, 'Contacto')).toContainText(telefono);
    await expect(tarjeta(page, 'Redes')).toContainText(`@luma${stamp}`);
  });

  test('un dato malo no guarda: el error sale en la hoja, la hoja no se cierra y el foco va al campo', async ({ page }) => {
    // No guarda nada: corre en los dos tamaños.
    await visit(page, '/panel/estudio');
    const dir = await abrir(page, 'Dirección');
    const direccion = dir.getByLabel('Calle y local');
    const before = await direccion.inputValue();
    await direccion.fill('');
    await dir.getByRole('button', { name: 'Guardar' }).click();
    await expect(dir.getByText('Corrige 1 dato para guardar', { exact: true })).toBeVisible();
    await expect(direccion).toHaveAttribute('aria-invalid', 'true');
    await expect(direccion).toBeFocused();
    await expect(dir).toBeVisible();
    await expect(listoDe(page)).toHaveCount(0);

    // Al corregirlo, el error se va al momento.
    await direccion.fill('Plaza Vivo');
    await expect(direccion).not.toHaveAttribute('aria-invalid', 'true');

    // El código postal solo acepta números, y lleva 5.
    const cp = dir.getByLabel('Código postal');
    await cp.fill('CP 77 5');
    await expect(cp).toHaveValue('775');
    await cp.blur();
    await expect(dir.getByText('El código postal lleva 5 números.')).toBeVisible();

    // La ✕ cierra sin guardar y lo escrito no se queda: al volver a abrir está lo de antes (D-69; crítica 1, 2026-12-15).
    await expect(dir.getByRole('button', { name: 'No, dejarlo así' })).toHaveCount(0);
    await dir.getByRole('button', { name: 'Cerrar' }).click();
    await expect(dir).toBeHidden();
    const otra = await abrir(page, 'Dirección');
    await expect(otra.getByLabel('Calle y local')).toHaveValue(before);
    await expect(otra.getByLabel('Código postal')).not.toHaveValue('775');
    await otra.getByRole('button', { name: 'Cerrar' }).click();
    await reload(page);
    const final = await abrir(page, 'Dirección');
    await expect(final.getByLabel('Calle y local')).toHaveValue(before);
  });

  test('la ✕ regresa lo escrito', async ({ page }) => {
    // No guarda nada: corre en los dos tamaños.
    await visit(page, '/panel/estudio');
    const contacto = await abrir(page, 'Contacto');
    const antes = await contacto.getByLabel('Correo').inputValue();
    await contacto.getByLabel('Correo').fill('otro-correo@prueba.mx');
    await expect(contacto.getByRole('button', { name: 'Guardar' })).toBeEnabled();
    await contacto.getByRole('button', { name: 'Cerrar' }).click();
    await expect(contacto).toBeHidden();
    const otra = await abrir(page, 'Contacto');
    await expect(otra.getByLabel('Correo')).toHaveValue(antes);
    // Sin cambios, guardar está apagado y dice por qué.
    await expect(otra.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
    await otra.getByRole('button', { name: 'Cerrar' }).click();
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

    // Cerrar sin guardar (con la ✕, D-69) no pierde nada: Deshacer vuelve a abrir la ventana con los cambios.
    await ventana(page).getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(ventana(page)).toBeHidden();
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await abreDia(page, 'Miércoles');
    await expect(dia(page, 'Miércoles').getByRole('button', { name: 'Miércoles, cierra a las 9:00 p. m.' })).toBeVisible();
  });

  test('el horario se guarda de una vez y el texto se arma solo', async ({ page }, info) => {
    soloComputadora(info);
    await visit(page, '/panel/estudio');
    const horario = tarjeta(page, 'Horario de atención');
    await expect(horario.getByText('Lunes a Sábado')).toBeVisible();
    await abreDia(page, 'Miércoles');
    await dia(page, 'Miércoles').getByRole('switch').click();
    await ventana(page).getByRole('button', { name: 'Guardar horario' }).click();
    await expect(listoDe(page)).toBeVisible();
    await expect(ventana(page)).toBeHidden();
    await expect(horario.getByText('Lun, Mar, Jue, Vie y Sáb')).toBeVisible();
    await expect(horario.getByText('Miércoles y Domingo')).toBeVisible();
    // La vista previa de la página muestra el cambio: el miércoles y el domingo, cerrados.
    await expect(page.getByRole('complementary', { name: 'Vista previa' }).getByText('Miércoles y Domingo: Cerrado')).toBeVisible();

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
    await expect(tarjeta(other, 'Horario de atención').getByText('Lunes a Sábado')).toBeVisible();
    await other.close();
  });

  test('si otra pestaña guardó antes: Ver lo nuevo y Guardar lo mío', async ({ page }, info) => {
    soloComputadora(info);
    const other = await page.context().newPage();
    await visit(page, '/panel/estudio');
    await visit(other, '/panel/estudio');
    // El correo vive en la hoja «Contacto»; cada pestaña abre la suya.
    const mail = (p: Page) => hoja(p, 'Contacto').getByLabel('Correo');
    const guardar = (p: Page) => hoja(p, 'Contacto').getByRole('button', { name: 'Guardar' }).click();
    const conflict = (p: Page) => hoja(p, 'Contacto').getByRole('alert').filter({ hasText: 'Alguien más cambió esto hace un momento.' });
    // El correo del estudio sale en Términos (politicas.alumna.ts, misma base): al final se regresa el de antes.
    await abrir(page, 'Contacto');
    const original = await mail(page).inputValue();
    expect(original).toContain('@');
    await abrir(other, 'Contacto');

    await mail(page).fill('primera@prueba.mx');
    await guardar(page);
    await expect(listoDe(page)).toBeVisible();
    await expect(hoja(page, 'Contacto')).toBeHidden();

    // La otra pestaña todavía tenía lo de antes: no pisa lo guardado sin avisar.
    await mail(other).fill('segunda@prueba.mx');
    await guardar(other);
    await expect(conflict(other)).toBeVisible();
    await expect(conflict(other)).toBeFocused();
    await other.getByRole('button', { name: 'Ver lo nuevo' }).click();
    await expect(mail(other)).toHaveValue('primera@prueba.mx');
    await expect(conflict(other)).toHaveCount(0);

    // Otra vuelta: esta vez gana lo de la segunda pestaña, sabiéndolo.
    await abrir(page, 'Contacto');
    await mail(page).fill('tercera@prueba.mx');
    await guardar(page);
    await expect(hoja(page, 'Contacto')).toBeHidden();
    await mail(other).fill('segunda@prueba.mx');
    await guardar(other);
    await expect(conflict(other)).toBeVisible();
    await other.getByRole('button', { name: 'Guardar lo mío' }).click();
    await expect(hoja(other, 'Contacto')).toBeHidden();

    await reload(page);
    await abrir(page, 'Contacto');
    await expect(mail(page)).toHaveValue('segunda@prueba.mx');

    // Regresa el correo de antes, para que las pruebas de después no dependan del orden.
    await mail(page).fill(original);
    await guardar(page);
    await expect(hoja(page, 'Contacto')).toBeHidden();
    await reload(page);
    await abrir(page, 'Contacto');
    await expect(mail(page)).toHaveValue(original);
  });

  // El correo del estudio sale en Términos de la app de las alumnas (politicas.alumna.ts), que corre después en la misma
  // base: «si otra pestaña guardó antes» lo deja como lo sembró e2e-prepare, también si falla a la mitad.
  test.afterEach(async ({ page }, info) => {
    if (info.title !== 'si otra pestaña guardó antes: Ver lo nuevo y Guardar lo mío' || info.status === 'skipped') return;
    for (const otra of page.context().pages()) if (otra !== page) await otra.close();
    await visit(page, '/panel/estudio');
    const contacto = await abrir(page, 'Contacto');
    const correo = contacto.getByLabel('Correo');
    if ((await correo.inputValue()) === SEED_SETTINGS.contacto.correo) return;
    await correo.fill(SEED_SETTINGS.contacto.correo);
    await contacto.getByRole('button', { name: 'Guardar' }).click();
    await expect(contacto).toBeHidden();
    await reload(page);
    const otra = await abrir(page, 'Contacto');
    await expect(otra.getByLabel('Correo')).toHaveValue(SEED_SETTINGS.contacto.correo);
  });

  test('con un dato malo en la hoja, el foco queda en ese campo', async ({ page }) => {
    // No guarda nada: corre en los dos tamaños.
    await visit(page, '/panel/estudio');
    const contacto = await abrir(page, 'Contacto');
    await contacto.getByLabel('Correo').fill('esto-no-es-un-correo');
    await contacto.getByRole('button', { name: 'Guardar' }).click();
    await expect(contacto.getByLabel('Correo')).toHaveAttribute('aria-invalid', 'true');
    await expect(contacto.getByLabel('Correo')).toBeFocused();
    await expect(contacto).toBeVisible();
    await contacto.getByRole('button', { name: 'Cerrar' }).click();
  });
});

/** Mueve a alguien con el teclado, en computadora: enfoca su asa, espacio para tomarla, una flecha y espacio para soltarla. */
async function mover(page: Page, nombre: string, flecha: 'ArrowDown' | 'ArrowUp') {
  await page.getByRole('button', { name: `Mover a ${nombre}` }).focus();
  await page.keyboard.press('Space');
  // dnd-kit empieza a oír las flechas un instante después de tomar a la persona: su anuncio (`DndLiveRegion`) dice cuándo,
  // y cambia cuando la flecha la movió.
  const vivo = page.locator('[id^="DndLiveRegion"]');
  await expect(vivo).toContainText(`${nombre} va al lugar`);
  const antes = (await vivo.textContent()) ?? '';
  await page.keyboard.press(flecha);
  await expect(vivo).not.toHaveText(antes);
  await page.keyboard.press('Space');
}

/** Quita a alguien desde su ficha: la hoja pregunta y «Sí, quitar del equipo» lo hace. */
async function quitarDelEquipo(page: Page, nombre: string) {
  await page.getByRole('button', { name: 'Quitar del equipo' }).click();
  const hoja = page.getByRole('dialog', { name: new RegExp(`^¿Quitar a ${nombre.replace(' ', '\\s')}\\s+del equipo\\?`) });
  await expect(hoja).toBeVisible();
  await hoja.getByRole('button', { name: 'Sí, quitar del equipo' }).click();
  await expect(page).toHaveURL(/\/panel\/equipo$/);
}

/** El botón de guardar de las pantallas con «Guardar» al final (apagado sin cambios, con «Cambia algo primero»). */
const guardar = (p: Page) => p.getByRole('button', { name: 'Guardar', exact: true });

test.describe('Equipo, con la dueña', () => {
  test.use({ storageState: DUENA });

  test('cambia el orden con el teclado y se queda guardado', async ({ page }, info) => {
    soloComputadora(info);
    await visit(page, '/panel/equipo');
    const rows = () => page.getByRole('region', { name: 'Orden en tu página' }).getByRole('listitem');
    await expect(rows().first()).toContainText('Ximena');
    await expect(rows().nth(1)).toContainText('Valeria');

    const saved1 = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/panel/equipo'));
    await mover(page, 'Ximena', 'ArrowDown');
    await expect(page.getByText('Moviste a Ximena al lugar 2.')).toBeVisible();
    await saved1;
    await expect(rows().first()).toContainText('Valeria');

    await reload(page);
    await expect(rows().first()).toContainText('Valeria');
    await expect(rows().nth(1)).toContainText('Ximena');

    // Se deja como estaba.
    const saved = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/panel/equipo'));
    await mover(page, 'Ximena', 'ArrowUp');
    await saved;
    await expect(rows().first()).toContainText('Ximena');
  });

  test('agrega a alguien, la edita con la vista previa, le pone foto y la oculta', async ({ page, isMobile }, info) => {
    // Cada proyecto agrega a su propia persona: las dos corridas no chocan.
    const name = info.project.name === 'computadora' ? 'Renata Prueba' : 'Renata Teléfono';
    // En computadora Equipo abre una hoja (ver "Equipo: lista y orden"); la pantalla completa sigue en /nueva.
    await visit(page, '/panel/equipo/nueva');
    await expect(page.getByRole('heading', { name: 'Agregar al equipo', level: 1 })).toBeVisible();

    // Sin nombre, agregar va apagado y dice qué falta.
    await expect(page.getByRole('button', { name: 'Ponle nombre primero' })).toBeDisabled();
    const preview = page.getByRole('complementary', { name: 'Su tarjeta en tu página' });
    if (!isMobile) await expect(preview).toContainText('Su nombre');
    await page.getByLabel('Nombre', { exact: true }).fill(name);
    await page.getByLabel('Certificación', { exact: true }).fill('Stott Pilates');
    if (!isMobile) {
      await expect(preview).toContainText(name);
      await expect(preview).toContainText('Stott Pilates');
    }
    await page.getByRole('button', { name: 'Agregar al equipo' }).click();
    // El «Listo» lleva «Publicar»: la persona nueva sale en la página cuando se publique.
    const listoAgregar = page.locator('[data-sonner-toast]').filter({ hasText: `Listo. Agregaste a ${name}. ${SALE_AL_PUBLICAR}` });
    await expect(listoAgregar).toBeVisible();
    await expect(listoAgregar.getByRole('button', { name: 'Publicar' })).toBeVisible();
    await expect(page).toHaveURL(/\/panel\/equipo\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();

    // La ficha: la tarjeta cambia mientras escribe (en computadora; el celular no trae vista previa).
    await page.getByLabel('Presentación', { exact: true }).fill('Da clases suaves y con mucha paciencia.');
    if (!isMobile) await expect(preview).toContainText('Da clases suaves y con mucha paciencia.');

    // Foto con recorte (en su hoja): se ve en la tarjeta antes de guardar, en 3:4.
    await uploadPhoto(page, VERTICAL);
    await expect(page.getByText('Listo, la foto se subió.')).toBeVisible();
    if (!isMobile) {
      await expect(preview.locator('img')).toHaveAttribute('src', PHOTO_SRC);
      await expectPhotoShape(page, await preview.locator('img').getAttribute('src'), 3 / 4);
    }
    await expect(page.getByRole('button', { name: 'Cambiar foto' })).toBeVisible();

    // Se guarda con el botón de abajo.
    await guardar(page).click();
    await expect(listoDe(page)).toBeVisible();
    await expect(guardar(page)).toHaveCount(0);

    await reload(page);
    await expect(page.getByLabel('Presentación', { exact: true })).toHaveValue('Da clases suaves y con mucha paciencia.');
    if (!isMobile) await expect(preview.locator('img')).toHaveAttribute('src', PHOTO_SRC);

    // "Se muestra en tu página": apagarlo la oculta al momento, y Deshacer la vuelve a mostrar.
    const show = page.getByRole('switch', { name: 'Se muestra en tu página' });
    await expect(show).toBeChecked();
    await show.click();
    // Nueva, sin publicar: la web no cambia (no dice «en unos minutos»).
    await expect(page.getByText(`Ocultaste a ${name}.`, { exact: true })).toBeVisible();
    await expect(show).not.toBeChecked();
    await expect(page.getByText('No se muestra en tu página', { exact: true })).toBeVisible();
    if (!isMobile) await expect(preview.getByText('No sale en tu página')).toBeVisible();
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
    await expect(show).toBeChecked();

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
    await expect(film.first()).toContainText('Ximena');

    await mover(page, 'Ximena', 'ArrowDown');
    await expect(rows(page).first()).toContainText('Valeria');
    // La tira de la página se reacomoda al momento.
    await expect(film.first()).toContainText('Valeria');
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
    await mover(page, 'Ximena', 'ArrowDown');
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
    // El «Listo» lleva «Publicar».
    const listoHoja = page.locator('[data-sonner-toast]').filter({ hasText: `Listo. Agregaste a Sofía Hoja. ${SALE_AL_PUBLICAR}` });
    await expect(listoHoja).toBeVisible();
    await expect(listoHoja.getByRole('button', { name: 'Publicar' })).toBeVisible();
    await expect(page).toHaveURL(/\/panel\/equipo\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { name: 'Sofía Hoja', level: 1 })).toBeVisible();

    // Si ya escribió algo más en su ficha, «Publicar» del aviso pregunta antes de salir, como la ✕ o un enlace.
    const ficha = page.url();
    const bio = page.getByLabel('Presentación', { exact: true });
    await bio.fill('Escrito sin guardar.');
    await page.getByRole('button', { name: 'Guardar', exact: true }).waitFor();
    await listoHoja.getByRole('button', { name: 'Publicar' }).click();
    const pregunta = page.getByRole('alertdialog', { name: '¿Salir sin guardar?' });
    await expect(pregunta).toBeVisible();
    await pregunta.getByRole('button', { name: 'Cancelar' }).click();
    await expect(pregunta).toBeHidden();
    await expect(page).toHaveURL(ficha);
    await expect(bio).toHaveValue('Escrito sin guardar.');
    // El aviso ya se fue: el foco queda en guardar.
    await expect(page.getByRole('button', { name: 'Guardar', exact: true })).toBeFocused();
  });

  test('"Qué es en LÜMA" cambia la tarjeta, y Quitar del equipo pregunta primero', async ({ page }, info) => {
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
    await expect(quitar).toHaveAccessibleDescription('Guarda tus cambios antes de quitar del equipo.');
    // Playwright no toca un botón apagado: se fuerza el clic para comprobar que no hace nada.
    await quitar.click({ force: true });
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).toHaveURL(fichaUrl);
    // Sin «Descartar»: se regresa lo cambiado y Quitar vuelve a estar a la mano.
    await page.getByLabel('Qué es en LÜMA', { exact: true }).selectOption({ label: 'Instructora' });
    await expect(card).toContainText('Instructora');
    await expect(quitar).not.toHaveAttribute('aria-disabled', 'true');

    // «No» no quita: sigue en Equipo.
    await quitar.click();
    const hoja = page.getByRole('dialog', { name: /^¿Quitar a Paula\sQuitar del equipo\?/ });
    await expect(hoja).toBeVisible();
    await hoja.getByRole('button', { name: 'No', exact: true }).click();
    await expect(hoja).toBeHidden();
    await expect(page).toHaveURL(fichaUrl);
    await visit(page, '/panel/equipo');
    await expect(rows(page).filter({ hasText: name })).toHaveCount(1);

    // «Sí, quitar del equipo»: sale de Equipo y su ficha ya no se abre.
    await visit(page, fichaUrl);
    await quitarDelEquipo(page, name);
    await expect(page.getByText(`Listo. Quitaste a ${name} del equipo.`, { exact: true })).toBeVisible();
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
    await expect(page.getByRole('button', { name: 'Subir a Ximena', exact: true })).toBeVisible();
    // Sin asa en el celular: se mueve con las flechas.
    await expect(page.getByRole('button', { name: 'Mover a Ximena' })).toHaveCount(0);

    // Las flechas guardan al momento y avisan con su Deshacer; la primera de la lista no puede subir.
    const lista = rows(page);
    const guardado = () => page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/panel/equipo'));
    await expect(page.getByRole('button', { name: 'Subir a Ximena', exact: true })).toBeDisabled();
    const baja = page.getByRole('button', { name: 'Bajar a Ximena', exact: true });
    const bajado = guardado();
    await baja.click();
    await bajado;
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Moviste a Ximena al lugar 2.' })).toBeVisible();
    await expect(lista.first()).toContainText('Valeria');
    await expect(baja).toBeFocused();

    // Quedó guardado: al recargar, Valeria va primero. Se deja como estaba subiendo a Ximena.
    await reload(page);
    await expect(lista.first()).toContainText('Valeria');
    await page.getByRole('button', { name: 'Cambiar el orden' }).click();
    const subido = guardado();
    await page.getByRole('button', { name: 'Subir a Ximena', exact: true }).click();
    await subido;
    await expect(lista.first()).toContainText('Ximena');

    await page.getByRole('button', { name: 'Listo', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Bajar a Ximena', exact: true })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Agregar al equipo' })).toBeVisible();
  });
});

test.describe('La ficha, con la dueña', () => {
  test.use({ storageState: DUENA });

  test('al llegar el botón dice «Cambia algo primero»; con un cambio dice «Guardar» y salir pregunta', async ({ page, isMobile }) => {
    // No guarda nada: corre en los dos tamaños.
    await visit(page, '/panel/equipo');
    await page.getByRole('link', { name: /^Gaby/ }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: /Gaby/ })).toBeVisible();
    // Al llegar no hay nada que guardar.
    await expect(page.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
    const bio = page.getByLabel('Presentación', { exact: true });
    await bio.fill(`Prueba de salir ${Date.now()}`);
    await expect(guardar(page)).toBeEnabled();

    // Con un cambio sin guardar, salir pregunta: en computadora por las migas; en el celular, por la ✕ (y el navegador no saca su cuadro).
    let cuadroDelNavegador = false;
    page.on('dialog', (d) => {
      cuadroDelNavegador = true;
      void d.dismiss();
    });
    if (isMobile) await page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' }).click();
    else await page.getByRole('navigation', { name: 'Dónde estás' }).getByRole('link', { name: 'Equipo' }).click();
    const pregunta = page.getByRole('alertdialog', { name: '¿Salir sin guardar?' });
    await expect(pregunta).toBeVisible();
    expect(cuadroDelNavegador).toBe(false);
    // Cancelar se queda con lo escrito.
    await pregunta.getByRole('button', { name: 'Cancelar' }).click();
    await expect(pregunta).toBeHidden();
    await expect(page.getByRole('heading', { level: 1, name: /Gaby/ })).toBeVisible();
    await expect(bio).toHaveValue(/^Prueba de salir /);
  });

  test('«Invitar al panel» abre Agregar persona con su ficha elegida y su nombre escrito', async ({ page }, info) => {
    soloComputadora(info);
    const name = 'Rosa Invitar';
    await visit(page, '/panel/equipo');
    await page.getByRole('button', { name: 'Agregar al equipo' }).click();
    const sheet = page.getByRole('dialog', { name: 'Agregar al equipo' });
    await sheet.getByLabel('Nombre como sale en la página').fill(name);
    await sheet.getByRole('button', { name: 'Agregar', exact: true }).click();
    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
    const fichaUrl = page.url();

    await page.getByRole('link', { name: 'Invitar al panel' }).click();
    await expect(page).toHaveURL(/\/panel\/usuarios\/nueva\?ficha=/);
    await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue(name);
    await expect(page.getByLabel(/ficha/i).locator('option:checked')).toHaveText(name);
    // Salir de ahí sin tocar nada no pregunta.
    await page.getByRole('navigation', { name: 'Dónde estás' }).getByRole('link', { name: 'Ajustes' }).click();
    await expect(page).toHaveURL(/\/panel\/ajustes$/);
    await expect(page.getByRole('alertdialog')).toHaveCount(0);

    // Se quita del equipo para no dejarla.
    await visit(page, fichaUrl);
    await quitarDelEquipo(page, name);
  });

  test('«Quitar del equipo» pregunta y «No» no quita a nadie', async ({ page }) => {
    // No quita nada: corre en los dos tamaños.
    await visit(page, '/panel/equipo');
    await page.getByRole('link', { name: /^Gaby/ }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: /Gaby/ })).toBeVisible();
    const ficha = page.url();
    await page.getByRole('button', { name: 'Quitar del equipo' }).click();
    const hoja = page.getByRole('dialog', { name: /^¿Quitar a Gaby/ });
    await expect(hoja).toBeVisible();
    await hoja.getByRole('button', { name: 'No', exact: true }).click();
    await expect(hoja).toBeHidden();
    await expect(page).toHaveURL(ficha);
    await visit(page, '/panel/equipo');
    await expect(page.getByRole('region', { name: 'Orden en tu página' }).getByRole('listitem').filter({ hasText: 'Gaby' })).toHaveCount(1);
  });
});

test.describe('Acomodar la foto, con la dueña', () => {
  test.use({ storageState: DUENA });

  type Area = { x: number; y: number; width: number; height: number };
  /** El recorte que devuelve el servidor al subir (/api/fotos) o al acomodar (/api/fotos/acomodar). */
  const cropFrom = async (res: Response) => {
    const body = (await res.json()) as { ok: true; data: { crop: Area | null } } | { ok: false; message: string };
    // Si no se guardó, que se lea por qué: el estado, el mensaje y, al acomodar, el recorte que se mandó.
    const sent = res.request().headers()['content-type']?.startsWith('application/json') ? ` · mandó ${res.request().postData()}` : '';
    if (!body.ok) throw new Error(`POST ${new URL(res.url()).pathname} → ${res.status()}: ${JSON.stringify(body)}${sent}`);
    return body.data.crop;
  };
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
    await guardar(page).click();
    await expect(listoDe(page)).toBeVisible();
    await expect(guardar(page)).toHaveCount(0);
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
    await expect(guardar(page)).toBeVisible();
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
    await expect(guardar(page)).toBeVisible();
    await guardar(page).click();
    await expect(listoDe(page)).toBeVisible();
    await expect(guardar(page)).toHaveCount(0);

    // Se quita del equipo para no dejarla.
    await quitarDelEquipo(page, name);
  });
});

test.describe('Galería, con la dueña', () => {
  test.use({ storageState: DUENA });

  /** Lo de la foto elegida: en la columna «La foto elegida» (computadora) o en su hoja (celular). */
  const detalleDe = (page: Page, desktop: boolean, nombre: string) =>
    desktop ? page.getByRole('complementary', { name: 'La foto elegida' }) : page.getByRole('dialog', { name: nombre, exact: true });

  test('elegir una foto la guarda al momento y el «Listo» lleva a Publicar', async ({ page }, info) => {
    // Cada proyecto usa su propio lugar: la computadora una cuadrada, el teléfono la grande.
    const desktop = info.project.name === 'computadora';
    const n = desktop ? 'Galería, arriba' : 'Galería, la grande';
    await visit(page, '/panel/galeria');
    const tile = page.getByRole('button', { name: n, exact: true });
    await tile.click();
    // En computadora la foto elegida queda marcada; en el celular la hoja tapa el plano.
    if (desktop) await expect(tile).toHaveAttribute('aria-pressed', 'true');
    const detalle = detalleDe(page, desktop, n);
    await expect(detalle.getByRole('button', { name: /^Elegir (otra )?foto$/ })).toBeVisible();
    await uploadPhoto(detalle, desktop ? HORIZONTAL : VERTICAL);
    // Sin botón de guardar: el «Listo» lleva «Publicar» y la foto ya está en su marco, entera, con su propia forma.
    const listoFoto = page.locator('[data-sonner-toast]').filter({ hasText: `Listo. Cambiaste la foto de «${n}». ${SALE_AL_PUBLICAR}` });
    await expect(listoFoto).toBeVisible();
    // En el celular la hoja tapa el plano: se cierra para ver la foto en su marco.
    if (!desktop) {
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    await expect(tile.locator('img')).toHaveAttribute('src', PHOTO_SRC);
    await expectPhotoShape(page, await tile.locator('img').getAttribute('src'), desktop ? ANCHA : ALTA, CHICA);
    await listoFoto.getByRole('button', { name: 'Publicar' }).click();
    await expect(page).toHaveURL(/\/panel\/publicar$/);

    // Quedó guardada sin tocar nada más.
    await visit(page, '/panel/galeria');
    await expect(page.getByRole('button', { name: n, exact: true }).locator('img')).toHaveAttribute('src', PHOTO_SRC);
  });

  test('una portada: se mueve, se acerca y se aleja dentro de su marco', async ({ page }, info) => {
    // Cada proyecto usa su propia portada.
    const desktop = info.project.name === 'computadora';
    const pagina = desktop ? 'Clases' : 'Nosotras';
    await visit(page, '/panel/galeria');
    await page.getByRole('radio', { name: pagina, exact: true }).click();
    const tile = page.getByRole('button', { name: 'Portada', exact: true });
    await tile.click();
    const detalle = detalleDe(page, desktop, 'Portada');
    await detalle.locator('input[type=file]').setInputFiles(HORIZONTAL);
    // Abre el recortador: en la columna (computadora) o en su hoja (celular).
    const recortador = page.getByRole('group', { name: /^Acomodar la foto/ });
    await expect(recortador).toBeVisible();
    await expect(page.getByText('deja lo importante al centro', { exact: false }).first()).toBeVisible();
    // Abre alejada al máximo: no se puede alejar más, sí acercar.
    const acercar = recortador.getByRole('button', { name: 'Acercar', exact: true });
    const alejar = recortador.getByRole('button', { name: 'Alejar', exact: true });
    await expect(alejar).toBeDisabled();
    await acercar.click();
    await expect(alejar).toBeEnabled();
    await alejar.click();
    await expect(alejar).toBeDisabled();
    // Nada del celular aparte.
    await expect(page.getByRole('button', { name: 'Mover solo el celular' })).toHaveCount(0);
    for (let i = 0; i < 12; i++) await recortador.getByRole('button', { name: 'Mover abajo' }).click();
    await page.getByRole('button', { name: 'Usar así' }).click();
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: `Listo. Cambiaste la foto de «Portada». ${SALE_AL_PUBLICAR}` })).toBeVisible();

    await reload(page);
    await page.getByRole('radio', { name: pagina, exact: true }).click();
    const tile2 = page.getByRole('button', { name: 'Portada', exact: true });
    const img = tile2.locator('img');
    await expect(img).toHaveAttribute('src', PHOTO_SRC);
    // La foto va entera y el marco, con su forma y lo que se dejó a la vista (la bajó: se ve la parte de arriba).
    await expectPhotoShape(page, await img.getAttribute('src'), ANCHA, CHICA);
    const box = (await tile2.boundingBox())!;
    expect(box.width / box.height).toBeCloseTo(16 / 7, 1);
    expect(await img.evaluate((i: HTMLImageElement) => parseFloat(i.style.objectPosition.split(' ')[1]))).toBeLessThan(40);
    // Acomodar abre como quedó y se puede volver a mover.
    await tile2.click();
    await detalleDe(page, desktop, 'Portada').getByRole('button', { name: 'Acomodar Portada' }).click();
    await expect(page.getByRole('group', { name: /^Acomodar la foto/ })).toBeVisible();
    await expect(page.getByRole('button', { name: desktop ? 'Guardar' : 'Usar así', exact: true })).toBeEnabled();
    // En celular la hoja de Acomodar lleva la ✕ (sin «Cancelar»; D-69; crítica 1, 2026-12-15).
    await page.getByRole('button', { name: desktop ? 'Dejarla como estaba' : 'Cerrar', exact: true }).click();
  });

  test('«Acomodar» se pinta en la columna y «Dejarla como estaba» deja la foto como estaba, con el foco en «Acomodar»', async ({ page }, info) => {
    // En computadora hay columna; en el celular el recortador abre su hoja (arriba).
    test.skip(info.project.name !== 'computadora', 'Solo computadora: la columna');
    await visit(page, '/panel/galeria');
    const tile = page.getByRole('button', { name: 'Galería, arriba', exact: true });
    await tile.click();
    const columna = page.getByRole('complementary', { name: 'La foto elegida' });
    // Se acomoda lo que se subió con su original: si el lugar aún no tiene una, se sube.
    const acomodar = columna.getByRole('button', { name: 'Acomodar Galería, arriba' });
    if ((await acomodar.count()) === 0) await uploadPhoto(columna, HORIZONTAL);
    const antes = await tile.locator('img').getAttribute('src');
    await acomodar.click();
    await expect(columna.getByRole('group', { name: 'Acomodar la foto: Galería, arriba' })).toBeVisible();
    await expect(columna.getByText('Acomodar la foto de', { exact: true })).toBeVisible();
    // Se mueve algo de verdad antes de dejarla como estaba.
    const marco = columna.getByRole('group', { name: 'Acomodar la foto: Galería, arriba' });
    const estiloAntes = await tile.locator('img').getAttribute('style');
    await marco.getByRole('button', { name: 'Acercar', exact: true }).click();
    await marco.getByRole('button', { name: 'Mover abajo' }).click();
    await columna.getByRole('button', { name: 'Dejarla como estaba' }).click();
    await expect(columna.getByRole('group', { name: /^Acomodar la foto/ })).toHaveCount(0);
    await expect(acomodar).toBeFocused();
    await expect(tile.locator('img')).toHaveAttribute('src', antes!);
    expect(await tile.locator('img').getAttribute('style')).toBe(estiloAntes);

    // Y acomodada de verdad, se guarda con su aviso.
    await acomodar.click();
    await columna.getByRole('group', { name: 'Acomodar la foto: Galería, arriba' }).getByRole('button', { name: 'Acercar', exact: true }).click();
    await columna.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: `Listo. Acomodaste la foto de «Galería, arriba». ${SALE_AL_PUBLICAR}` })).toBeVisible();
  });

  test('a 1024 con el menú abierto, tocar una foto la abre en la columna; con la letra más grande, en una hoja', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Solo computadora');
    await page.setViewportSize({ width: 1024, height: 900 });
    await visit(page, '/panel/galeria');
    const tile = page.getByRole('button', { name: 'Nuestras clases', exact: true });
    await tile.click();
    await expect(page.getByRole('complementary', { name: 'La foto elegida' }).getByRole('button', { name: /^Elegir (otra )?foto$/ })).toBeVisible();

    // Con la letra más grande la columna no cabe: la misma foto se abre en la hoja. En ningún caso deja de abrir algo.
    await page.evaluate(() => document.documentElement.setAttribute('data-letra', 'mas-grande'));
    await visit(page, '/panel/galeria');
    await page.evaluate(() => document.documentElement.setAttribute('data-letra', 'mas-grande'));
    await page.getByRole('button', { name: 'Nuestras clases', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Nuestras clases', exact: true })).toBeVisible();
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

  test('una presentación de 190 letras dice cuánto sobra y no se guarda', async ({ page }) => {
    await visit(page, '/panel/equipo');
    await page.getByRole('link', { name: /Gaby/ }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: /Gaby/ })).toBeVisible();
    const bio = page.getByLabel('Presentación', { exact: true });
    const before = await bio.inputValue();
    await bio.fill('x'.repeat(190));
    await expect(page.getByText('Te pasaste por 10')).toBeVisible();
    await guardar(page).click();
    await expect(page.getByText('El texto no cabe en la tarjeta. Quítale unas palabras: lo tachado es lo que sobra.')).toBeVisible();
    await expect(bio).toBeFocused();
    // No se mandó: los cambios siguen sin guardar. Al dejarla como estaba, ya no hay nada que guardar.
    await expect(guardar(page)).toBeVisible();
    await bio.fill(before);
    await expect(page.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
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

    // Se abre su cuenta: la página en computadora, la hoja en celular.
    await expect(page.getByRole('heading', { name: `Coach ${ficha}` }).locator('visible=true')).toBeVisible();
    const cuentaPath = new URL(page.url()).pathname;
    expect(cuentaPath).toMatch(/^\/panel\/usuarios\/[^/]+$/);

    // La ficha dice con qué puesto entra y lleva a su cuenta.
    await visit(page, '/panel/equipo');
    await page.getByRole('region', { name: 'Orden en tu página' }).getByRole('link', { name: new RegExp(`^${ficha}`) }).first().click();
    const cuenta = page.getByRole('link', { name: /^Entra al panel como / });
    await expect(cuenta).toBeVisible();
    await expect(cuenta).toHaveAttribute('href', cuentaPath);
  });
});

test.describe('Ver como, con la dueña', () => {
  test.use({ storageState: DUENA });

  test('mira el panel como la coach sin poder guardar ni subir fotos', async ({ page }, info) => {
    // La cookie de "Ver como" es de cada pestaña de prueba, pero basta con un tamaño de pantalla.
    soloComputadora(info);
    await visit(page, '/panel/usuarios');
    await page.getByRole('link', { name: /Coach Prueba/ }).first().click();
    await expect(page.getByRole('heading', { name: 'Coach Prueba', level: 1 })).toBeVisible();
    const memberUrl = page.url();
    await page.getByRole('button', { name: 'Ver el panel como Coach Prueba' }).click();

    await expect(page).toHaveURL(/\/panel$/);
    const banner = page.getByRole('region', { name: 'Ver como' });
    await expect(banner).toContainText('Viendo como Coach Prueba');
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
    await expect(page.getByRole('button', { name: 'Dejar mi foto actual' })).toHaveCount(0);

    // Guardar también se rechaza.
    await reload(page);
    await page.getByLabel('Tu presentación', { exact: true }).fill('Esto no se debe guardar.');
    await page.getByRole('button', { name: 'Mandar a revisión' }).click();
    await expect(page.getByRole('alert').filter({ hasText: VIEW_AS_BLOCKED })).toBeVisible();
    await expect(page.getByText('Gerencia lo está revisando')).toHaveCount(0);

    await banner.getByRole('button', { name: 'Volver a mi panel' }).click();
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
      await expect(page.getByRole('heading', { name: 'Esta parte no está en tu cuenta' })).toBeVisible();
    }
  });

  test('el menú solo le ofrece lo que puede abrir', async ({ page, isMobile }) => {
    await visit(page, '/panel');
    if (isMobile) {
      // En el teléfono: Inicio, Mis clases (B2: Clases ya tiene pantalla), Mi perfil y Cuenta; no hay «Más».
      const bar = page.getByRole('navigation', { name: 'Secciones' });
      await expect(bar.getByRole('link')).toHaveText(['Inicio', 'Mis clases', 'Mi perfil', 'Cuenta']);
      await expect(page.getByRole('button', { name: 'Más' })).toHaveCount(0);
      await bar.getByRole('link', { name: 'Mi perfil' }).click();
      await expect(page.getByRole('heading', { name: 'Así te ven en LÜMA', level: 1 })).toBeVisible();
    } else {
      // En computadora tampoco: lo que no puede abrir no aparece. Sin «Cuenta»: lleva a ella la foto de abajo (crítica 1, 2026-12-15).
      const menu = page.getByRole('navigation', { name: 'Menú principal' });
      await expect(menu.getByRole('link')).toHaveText(['Inicio', 'Mis clases', 'Mi perfil']); // B2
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
    await page.getByRole('button', { name: 'Mandar a revisión' }).click();
    await expect(page.getByText('No cabe en la tarjeta. Quítale unas palabras para poder mandarla.')).toBeVisible();
    await expect(bio).toBeFocused();
    await bio.press('Backspace');
    await bio.press('Backspace');
    await bio.press('Backspace');
    await expect(page.getByText('180 de 180')).toBeVisible();
    await expect(page.getByText('No cabe en la tarjeta. Quítale unas palabras para poder mandarla.')).toHaveCount(0);
    // Con lo escrito, mandar sigue prendido (sin «Descartar»: dejarla como estaba es escribir lo de antes).
    await expect(page.getByRole('button', { name: 'Mandar a revisión' })).toBeEnabled();
  });

  test('sube una foto nueva y puede dejar la que ya tiene', async ({ page, isMobile }) => {
    // Su tarjeta: a la derecha en computadora; en el teléfono, en una hoja con "Ver mi tarjeta".
    async function card(look: (c: Locator) => Promise<void>) {
      if (!isMobile) return look(page.getByRole('complementary', { name: 'Tu tarjeta', exact: true }));
      await page.getByRole('button', { name: 'Ver mi tarjeta' }).click();
      const sheet = page.getByRole('dialog', { name: 'Tu tarjeta' });
      await look(sheet);
      await page.keyboard.press('Escape');
      await expect(sheet).toHaveCount(0);
    }
    await visit(page, '/panel/mi-perfil');
    let current: string | null = null;
    await card(async (c) => {
      await expect(c.getByRole('img', { name: 'Tu foto que sale hoy en la página' })).toBeVisible();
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
    // Sin cambios, mandar va apagado y dice por qué (ya no se esconde).
    await expect(page.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
    await card(async (c) => {
      await expect(c.getByRole('img', { name: 'Tu foto que sale hoy en la página' })).toBeVisible();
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

  test('un Enter antes de que lleguen las personas no abre a otra si cambias lo escrito', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'El buscador es solo de computadora.');
    await visit(page, '/panel/ajustes');
    // La lista de personas tarda: se detiene su respuesta hasta soltarla.
    let soltar = () => {};
    const suelta = new Promise<void>((listo) => (soltar = listo));
    await page.route('**/panel/ajustes', async (ruta) => {
      if (ruta.request().method() === 'POST') await suelta;
      await ruta.continue();
    });
    // Cada ficha o cuenta que se pida queda anotada: así se sabe si alguna se abrió, aunque la pantalla no alcance a cambiar.
    const abiertas: string[] = [];
    page.on('request', (r) => {
      if (/\/panel\/(equipo|usuarios)\/[0-9a-f-]{36}/.test(r.url())) abiertas.push(r.url());
    });
    const pedida = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/panel/ajustes'));
    await page.keyboard.press('Control+k');
    await pedida;
    const campo = page.getByRole('combobox', { name: 'Buscar' });
    await campo.fill('gaby');
    await page.keyboard.press('Enter');
    await campo.fill('valeria');
    soltar();
    await expect(page.getByRole('option', { name: /Valeria/ }).first()).toBeVisible();
    // Aquel Enter ya no vale: el buscador sigue abierto y sirve para ir a otro lado, sin pasar por nadie.
    await campo.fill('galería');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/panel\/galeria$/);
    expect(abiertas).toEqual([]);
  });

  test('con cambios sin guardar, el buscador pregunta antes de salir', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'El buscador es solo de computadora.');
    // En Estudio el cambio vive en una hoja (modal: el buscador no se alcanza); la ficha de una persona lo tiene en la pantalla.
    await visit(page, '/panel/equipo');
    await page.getByRole('link', { name: /^Gaby/ }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: /Gaby/ })).toBeVisible();
    const fichaUrl = page.url();
    const bio = page.getByLabel('Presentación', { exact: true });
    const escrito = `Prueba del buscador ${Date.now()}`;
    await bio.fill(escrito);
    await page.getByRole('region', { name: 'Barra de arriba' }).getByRole('button', { name: /^Buscar/ }).click();
    await page.getByRole('combobox', { name: 'Buscar' }).fill('galería');
    await page.keyboard.press('Enter');
    const pregunta = page.getByRole('alertdialog', { name: '¿Salir sin guardar?' });
    await expect(pregunta).toBeVisible();
    await expect(page).toHaveURL(fichaUrl);

    // Cancelar se queda en la ficha con lo escrito.
    await pregunta.getByRole('button', { name: 'Cancelar' }).click();
    await expect(pregunta).toBeHidden();
    await expect(page).toHaveURL(fichaUrl);
    await expect(bio).toHaveValue(escrito);

    // «Salir sin guardar» lleva a Galería.
    await page.getByRole('region', { name: 'Barra de arriba' }).getByRole('button', { name: /^Buscar/ }).click();
    await page.getByRole('combobox', { name: 'Buscar' }).fill('galería');
    await page.keyboard.press('Enter');
    await page.getByRole('alertdialog', { name: '¿Salir sin guardar?' }).getByRole('button', { name: 'Salir sin guardar' }).click();
    await expect(page).toHaveURL(/\/panel\/galeria$/);
  });
});

test.describe('Salir con cambios sin guardar, con la dueña', () => {
  test.use({ storageState: DUENA });

  test('con cambios sin guardar, tocar el menú pregunta y «Salir sin guardar» sale', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'El menú lateral es de computadora.');
    await visit(page, '/panel/equipo');
    await page.getByRole('link', { name: /^Gaby/ }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: /Gaby/ })).toBeVisible();
    await page.getByLabel('Presentación', { exact: true }).fill(`Prueba del menú ${Date.now()}`);
    await page.getByRole('navigation', { name: 'Menú principal' }).getByRole('link', { name: 'Ajustes' }).click();
    await expect(page).toHaveURL(/\/panel\/equipo\/[^/]+$/);
    const pregunta = page.getByRole('alertdialog', { name: '¿Salir sin guardar?' });
    await expect(pregunta).toBeVisible();
    await pregunta.getByRole('button', { name: 'Salir sin guardar' }).click();
    await expect(page).toHaveURL(/\/panel\/ajustes$/);
  });
});

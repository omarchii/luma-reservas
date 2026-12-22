import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { COACH, DUENA, RECEPCION, revisarAccesibilidad, visit } from './helpers';

// Ajustes › Paquetes (plan de Ajustes, C4). Con poco ancho, tarjetas; con más, la tabla. Lo que guarda va solo en
// computadora y deja todo como estaba; lo que crea lleva un nombre que no se repite y queda sin vender.
const RUTA = '/panel/ajustes/paquetes';
const minuscula = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** La hoja de un paquete: el lápiz de su renglón si se ve la tabla; si no, su tarjeta. */
async function abrir(page: Page, nombre: string) {
  const lapiz = page.getByRole('button', { name: `Cambiar ${nombre}` });
  if (await lapiz.isVisible()) await lapiz.click();
  else await page.getByRole('main').getByRole('button', { name: new RegExp(`^${nombre}`) }).click();
  const h = page.getByRole('dialog');
  await expect(h).toBeVisible();
  return h;
}
/** Un renglón de los que se venden (la tabla «Paquetes»; la de «Ya no se venden» es otra). */
const fila = (page: Page, nombre: string) =>
  page.getByRole('main').getByRole('table', { name: 'Paquetes', exact: true }).getByRole('row', { name: new RegExp(`^${nombre}`) });
/** «Ya no se venden», abierta (empieza cerrada; sin ninguno, no está). false si no está. */
async function abrirFuera(page: Page) {
  const boton = page.getByRole('main').getByRole('button', { name: /^Ya no se venden/ });
  if ((await boton.count()) === 0) return false;
  if ((await boton.getAttribute('aria-expanded')) !== 'true') await boton.click();
  // La lista de adentro se monta al cambiar el estado: se espera a que esté antes de contar nada.
  await expect(boton).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('main').getByRole('region', { name: 'Ya no se venden', exact: true }).locator(':scope > div')).toBeVisible();
  return true;
}
/** Un renglón de los que ya no se venden (con la lista abierta). */
const filaFuera = (page: Page, nombre: string) =>
  page.getByRole('main').getByRole('table', { name: 'Ya no se venden', exact: true }).getByRole('row', { name: new RegExp(`^${nombre}`) });
/** Si ese paquete está entre los que ya no se venden (en tabla o, en celular, en tarjetas). */
async function noSeVende(page: Page, nombre: string) {
  if (!(await abrirFuera(page))) return false;
  return (await page.getByRole('main').getByRole('region', { name: 'Ya no se venden', exact: true }).getByText(nombre, { exact: true }).count()) > 0;
}
/** Elimina los «Prueba …» que una prueba creó y dejó (se cayó a la mitad): nunca se vendieron (crítica 1, F5). */
async function eliminarPruebas(page: Page) {
  await abrirFuera(page);
  const filas = page.getByRole('main').getByRole('row', { name: /^Prueba \d+/ });
  for (let n = await filas.count(); n > 0; n--) {
    const nombre = (await filas.first().innerText()).match(/^Prueba \d+/)?.[0];
    if (!nombre) break;
    const h = await abrir(page, nombre);
    await h.getByRole('button', { name: 'Eliminar' }).click();
    await h.getByRole('button', { name: 'Sí, eliminarlo' }).click();
    await expect(h).toBeHidden();
    await expect(page.getByRole('main').getByRole('row', { name: new RegExp(`^${nombre}`) })).toHaveCount(0);
  }
}

/** Lo que una prueba que guarda pudo dejar distinto, de regreso como lo deja e2e-prepare (las demás lo esperan). */
async function regresar(page: Page, nombre: string, v: { precio: string; dias: string; recomendado: boolean }) {
  if (await noSeVende(page, nombre)) {
    // Desde su renglón, sin abrir la hoja (crítica 1, F5).
    await filaFuera(page, nombre).getByRole('button', { name: 'Volver a vender' }).click();
    await expect(page.getByText(`Listo. ${nombre} se vende otra vez.`)).toBeVisible();
    await expect(fila(page, nombre)).toBeVisible();
  }
  const h = await abrir(page, nombre);
  await h.getByLabel('Precio').fill(v.precio);
  await h.getByLabel('Días para usarlas').fill(v.dias);
  const rec = h.getByRole('switch', { name: 'Es el recomendado' });
  if ((await rec.isChecked()) !== v.recomendado) await rec.click();
  await h.getByRole('button', { name: `Guardar ${nombre}` }).click();
  await expect(h).toBeHidden();
}

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });

  // Las que guardan van solo en computadora y, pase lo que pase (también si se acabó el tiempo), dejan 8, 12 y 16 clases
  // como estaban: en un gancho y no al final de cada una (como icono.spec.ts; revisión C4, B1).
  let guardo = false;
  const guarda = (info: TestInfo) => {
    test.skip(info.project.name !== 'computadora', 'Guarda: solo en computadora.');
    guardo = true;
  };
  test.afterEach(async ({ page }) => {
    if (!guardo) return;
    guardo = false;
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.context().setOffline(false);
    await visit(page, RUTA);
    await expect(page.getByRole('main').getByRole('table', { name: 'Paquetes', exact: true })).toBeVisible();
    await regresar(page, '8 clases', { precio: '1,450', dias: '30', recomendado: false });
    await regresar(page, '16 clases', { precio: '2,650', dias: '45', recomendado: false });
    await regresar(page, '12 clases', { precio: '2,100', dias: '30', recomendado: true });
    // Los «Prueba …» que una prueba creó y se quedaron (se cayó a la mitad) se eliminan: si no, saldrían en la app de la
    // alumna y en las hojas que venden (revisión C4, B8; crítica 1, F5: ya se pueden eliminar).
    await eliminarPruebas(page);
  });

  test('los seis, como los ve la alumna o en lista con el costo por clase', async ({ page }) => {
    await visit(page, RUTA);
    await expect(page.getByRole('heading', { level: 1, name: 'Paquetes' })).toBeVisible();
    const main = page.getByRole('main');
    if (await main.getByRole('table').isVisible()) {
      await expect(fila(page, '12 clases')).toContainText('$175');
      await expect(fila(page, '12 clases')).toContainText('El recomendado');
      await expect(fila(page, 'Ilimitado')).toContainText('Sin límite');
      await expect(fila(page, 'Ilimitado')).toContainText('—');
    } else {
      const tarjeta = (n: string) => main.getByRole('button', { name: new RegExp(`^${n}`) });
      await expect(tarjeta('12 clases')).toContainText('$2,100');
      await expect(tarjeta('12 clases')).toContainText('El recomendado');
      await expect(tarjeta('Clase muestra')).toContainText('1 clase · 30 días');
      await expect(tarjeta('Clase muestra')).toContainText('Una vez por alumna');
    }
    await expect(main.getByRole('button', { name: 'Paquete nuevo' })).toBeVisible();
    await expect(main.getByText('Así salen en la app y en lumapilates.mx')).toBeVisible();
    await revisarAccesibilidad(page);
  });

  test('la hoja: un solo renglón de apoyo en celular; la clase muestra no es la recomendada y es de una clase; el Ilimitado, sin límite', async ({ page }, info) => {
    await visit(page, RUTA);
    let h = await abrir(page, '12 clases');
    await expect(h).toHaveAccessibleName('12 clases');
    // «Solo uno a la vez», solo en la ventana (decisión del usuario, 2026-12-13).
    await expect(h.getByText('Solo uno a la vez')).toHaveCount(info.project.name === 'telefono' ? 0 : 1);
    await page.keyboard.press('Escape');
    await expect(h).toBeHidden();
    h = await abrir(page, 'Clase muestra');
    await expect(h).toHaveAccessibleName('Clase muestra');
    await expect(h.getByText(/^Es la clase muestra/)).toBeVisible();
    // Apagado y a la vista (bloque 13, parte 4); su renglón, solo en la ventana.
    await expect(h.getByRole('switch', { name: 'Es el recomendado' })).toBeDisabled();
    await expect(h.getByText('La clase muestra no puede serlo')).toHaveCount(info.project.name === 'telefono' ? 0 : 1);
    await expect(h.getByLabel('Clases', { exact: true })).toBeDisabled();
    await expect(h.getByLabel('Clases', { exact: true })).toHaveValue('1');
    await page.keyboard.press('Escape');
    await expect(h).toBeHidden();
    h = await abrir(page, 'Ilimitado');
    await expect(h.getByLabel('Clases', { exact: true })).toHaveValue('Sin límite');
    await expect(h.getByLabel('Clases', { exact: true })).toBeDisabled();
  });

  test('lo que el servidor no acepta sale solo, en la hoja, con su campo marcado', async ({ page }) => {
    await visit(page, RUTA);
    await page.getByRole('main').getByRole('button', { name: 'Paquete nuevo' }).click();
    const h = page.getByRole('dialog', { name: 'Paquete nuevo' });
    await expect(h.getByText('Se empieza a vender al guardarlo.')).toBeVisible();
    await expect(h.getByRole('button', { name: 'Escribe su nombre y su precio' })).toBeDisabled();
    await h.getByLabel('Nombre', { exact: true }).fill('8 clases');
    await h.getByLabel('Precio').fill('900');
    await h.getByLabel('Clases', { exact: true }).fill('5');
    await h.getByLabel('Días para usarlas').fill('20');
    await h.getByRole('button', { name: 'Guardar 8 clases' }).click();
    // Junto a su campo (bloque 13, parte 6), que lo nombra.
    const alerta = h.getByRole('alert');
    await expect(alerta).toHaveText('Ya hay un paquete con ese nombre.');
    await expect(h.getByLabel('Nombre', { exact: true })).toHaveAttribute('aria-invalid', 'true');
    await expect(h.getByLabel('Nombre', { exact: true })).toHaveAttribute('aria-describedby', (await alerta.getAttribute('id')) ?? 'sin-id');
    await expect(h.getByText('Solo uno a la vez')).toHaveCount(0);
    // Con error, va solo el error: sin el renglón bajo el título (D-54).
    await expect(h.getByText('Se empieza a vender al guardarlo.')).toHaveCount(0);
    await h.getByLabel('Nombre', { exact: true }).fill('Prueba sin precio');
    await h.getByLabel('Precio').fill('0');
    await h.getByRole('button', { name: 'Guardar prueba sin precio' }).click();
    await expect(h.getByRole('alert')).toHaveText('Un paquete no cuesta $0: para darlo sin cobrar, se da como cortesía.');
    await expect(h.getByLabel('Precio')).toHaveAttribute('aria-invalid', 'true');
    await revisarAccesibilidad(page, '[role="dialog"]');
  });

  test('crear uno, dejar de venderlo (pregunta antes) y «Deshacer»; volver a venderlo desde «Ya no se venden»; eliminarlo (pregunta antes)', async ({ page }, info) => {
    guarda(info);
    const nombre = `Prueba ${Date.now()}`;
    await visit(page, RUTA);
    await page.getByRole('main').getByRole('button', { name: 'Paquete nuevo' }).click();
    const h = page.getByRole('dialog');
    await h.getByLabel('Nombre', { exact: true }).fill(nombre);
    await h.getByLabel('Renglón de apoyo (opcional)').fill('Solo para la prueba');
    await h.getByLabel('Precio').fill('$1,200');
    await h.getByLabel('Clases', { exact: true }).fill('6');
    await h.getByLabel('Días para usarlas').fill('30');
    await h.getByRole('button', { name: `Guardar ${minuscula(nombre)}` }).click();
    await expect(page.getByText(`Listo. ${nombre} ya se vende en la app y en la web.`)).toBeVisible();
    // Al crear, sin «Deshacer» (decisión del usuario, 2026-12-13).
    await expect(page.getByRole('button', { name: 'Deshacer' })).toHaveCount(0);
    await expect(fila(page, nombre)).toContainText('$200');
    await expect(fila(page, nombre)).toContainText('$1,200');

    // «Se vende» ya no es interruptor: abajo, «Dejar de vender» y, como nunca se vendió, «Eliminar» (crítica 1, F5).
    await abrir(page, nombre);
    await expect(h.getByRole('switch', { name: 'Se vende' })).toHaveCount(0);
    await expect(h.getByRole('button', { name: 'Eliminar' })).toBeVisible();
    await h.getByRole('button', { name: 'Dejar de vender' }).click();
    await expect(h).toHaveAccessibleName(`¿Dejar de vender ${minuscula(nombre)}?`);
    // Nadie lo tiene: sin los dos números (bloque 13, parte 5).
    await expect(h.getByText('Nadie lo tiene hoy.')).toBeVisible();
    await expect(h.getByText('para usarlo')).toHaveCount(0);
    await h.getByRole('button', { name: 'Sí, dejar de venderlo' }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText(`Listo. ${nombre} ya no se vende.`)).toBeVisible();
    await expect(fila(page, nombre)).toHaveCount(0);
    // «Ya no se venden» sigue cerrada: solo cambia su número.
    await expect(page.getByRole('main').getByRole('button', { name: /^Ya no se venden/ })).toHaveAttribute('aria-expanded', 'false');
    expect(await noSeVende(page, nombre)).toBe(true);
    // «Deshacer»: se vende otra vez.
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
    await expect(fila(page, nombre)).toBeVisible();

    await abrir(page, nombre);
    await h.getByRole('button', { name: 'Dejar de vender' }).click();
    await h.getByRole('button', { name: 'Sí, dejar de venderlo' }).click();
    await expect(h).toBeHidden();
    // Desde su renglón, sin abrir la hoja.
    expect(await noSeVende(page, nombre)).toBe(true);
    await filaFuera(page, nombre).getByRole('button', { name: 'Volver a vender' }).click();
    await expect(page.getByText(`Listo. ${nombre} se vende otra vez.`)).toBeVisible();
    await expect(fila(page, nombre)).toBeVisible();

    // «Eliminar» pregunta con su «No…» y sin ✕; «No, dejarlo» regresa a la hoja.
    await abrir(page, nombre);
    await h.getByRole('button', { name: 'Eliminar' }).click();
    await expect(h).toHaveAccessibleName(`¿Eliminar ${minuscula(nombre)}?`);
    await expect(h.getByText('Se borra para siempre.')).toBeVisible();
    await expect(h.getByRole('button', { name: 'Cerrar', exact: true })).toHaveCount(0);
    await h.getByRole('button', { name: 'No, dejarlo' }).click();
    await expect(h).toHaveAccessibleName(nombre);
    await h.getByRole('button', { name: 'Eliminar' }).click();
    await h.getByRole('button', { name: 'Sí, eliminarlo' }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText(`Listo. ${nombre} ya no existe.`)).toBeVisible();
    await expect(page.getByRole('main').getByText(nombre, { exact: true })).toHaveCount(0);
  });

  test('uno que ya se vendió no ofrece «Eliminar»; uno que no se vende, «Volver a vender» en la hoja y sin «Es el recomendado»', async ({ page }) => {
    await visit(page, RUTA);
    let h = await abrir(page, '12 clases');
    await expect(h.getByRole('button', { name: 'Dejar de vender' })).toBeVisible();
    await expect(h.getByRole('button', { name: 'Eliminar' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(h).toBeHidden();
    h = await abrir(page, 'Clase muestra');
    await expect(h.getByRole('button', { name: 'Eliminar' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(h).toBeHidden();
    // «Promoción de enero» no se vende (e2e-prepare la siembra sin CAPTURAS, sin alumnas).
    expect(await noSeVende(page, 'Promoción de enero')).toBe(true);
    h = await abrir(page, 'Promoción de enero');
    await expect(h.getByRole('button', { name: 'Volver a vender' })).toBeVisible();
    await expect(h.getByRole('switch', { name: 'Es el recomendado' })).toHaveCount(0);
    await expect(h.getByRole('button', { name: 'Dejar de vender' })).toHaveCount(0);
    await revisarAccesibilidad(page, '[role="dialog"]');
  });

  test('cambiar el precio sale al guardar, y «Deshacer» lo regresa', async ({ page }, info) => {
    guarda(info);
    await visit(page, RUTA);
    const h = await abrir(page, '8 clases');
    await h.getByLabel('Precio').fill('1500');
    await h.getByRole('button', { name: 'Guardar 8 clases' }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText('Listo. 8 clases ya cambió en la app y en la web.')).toBeVisible();
    await expect(fila(page, '8 clases')).toContainText('$1,500');
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
    await expect(fila(page, '8 clases')).toContainText('$1,450');
  });

  test('«Deshacer» de un cambio lo regresa todo, también el recomendado de antes', async ({ page }, info) => {
    guarda(info);
    await visit(page, RUTA);
    const h = await abrir(page, '8 clases');
    await h.getByRole('switch', { name: 'Es el recomendado' }).click();
    await h.getByRole('button', { name: 'Guardar 8 clases' }).click();
    await expect(h).toBeHidden();
    await expect(fila(page, '8 clases')).toContainText('El recomendado');
    await expect(fila(page, '12 clases')).not.toContainText('El recomendado');
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
    await expect(fila(page, '12 clases')).toContainText('El recomendado');
    await expect(fila(page, '8 clases')).not.toContainText('El recomendado');
  });

  test('cambiar el precio y el recomendado y dejar de venderlo en la misma hoja: «Deshacer» lo regresa todo', async ({ page }, info) => {
    guarda(info);
    await visit(page, RUTA);
    const h = await abrir(page, '8 clases');
    await h.getByLabel('Precio').fill('1,600');
    await h.getByRole('switch', { name: 'Es el recomendado' }).click();
    await h.getByRole('button', { name: 'Dejar de vender' }).click();
    await h.getByRole('button', { name: 'Sí, dejar de venderlo' }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText('Listo. 8 clases ya no se vende.')).toBeVisible();
    await expect(fila(page, '8 clases')).toHaveCount(0);
    expect(await noSeVende(page, '8 clases')).toBe(true);
    await expect(filaFuera(page, '8 clases')).toContainText('$1,600');
    await expect(fila(page, '12 clases')).not.toContainText('El recomendado');
    // Se vende otra vez, con el precio de antes, y la marca vuelve a «12 clases» (revisión C4, M1).
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
    await expect(fila(page, '8 clases')).toContainText('$1,450');
    await expect(fila(page, '8 clases')).toBeVisible();
    await expect(fila(page, '8 clases')).not.toContainText('El recomendado');
    await expect(fila(page, '12 clases')).toContainText('El recomendado');
  });

  test('cambiar la vigencia, con Textos legales: «Los Términos dicen otra cosa» con el «Listo» y «Deshacer» arriba, que lo regresa', async ({ page }, info) => {
    guarda(info);
    // La hoja sale porque los Términos nombran «45 días» (la vigencia de 16 clases).
    await visit(page, RUTA);
    const h = await abrir(page, '16 clases');
    await h.getByLabel('Días para usarlas').fill('40');
    await h.getByRole('button', { name: 'Guardar 16 clases' }).click();
    await expect(h).toHaveAccessibleName('Los Términos dicen otra cosa');
    await expect(h.getByText(/^Dicen «.*45 días.*»\.$/)).toBeVisible();
    await expect(h.getByRole('link', { name: 'Abrir los Términos' })).toHaveAttribute('href', /^\/panel\/ajustes\/textos\/terminos\?parte=/);
    // Arriba, mientras la hoja pregunta (bloque 13, parte 2).
    await expect(page.getByText('Listo. 16 clases ya cambió en la app y en la web.')).toBeVisible();
    // «Deshacer» con la hoja abierta: la hoja se cierra (ya no hay cambio por el que preguntar) y todo queda como estaba.
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
    await expect(fila(page, '16 clases')).toContainText('45 días');
  });

  test('un cambio que los Términos no nombran va directo al «Listo», sin la hoja; y de regreso', async ({ page }, info) => {
    guarda(info);
    // El precio no está en los Términos: `enTextos` solo se calcula si cambia la vigencia, así que sale vacío.
    await visit(page, RUTA);
    let h = await abrir(page, '8 clases');
    await h.getByLabel('Precio').fill('1,500');
    await h.getByRole('button', { name: 'Guardar 8 clases' }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText('Listo. 8 clases ya cambió en la app y en la web.')).toBeVisible();
    await expect(fila(page, '8 clases')).toContainText('$1,500');
    h = await abrir(page, '8 clases');
    await h.getByLabel('Precio').fill('1,450');
    await h.getByRole('button', { name: 'Guardar 8 clases' }).click();
    await expect(h).toBeHidden();
    await expect(fila(page, '8 clases')).toContainText('$1,450');
  });

  // Los topes (3c, F6; `xf-tope` a `xf-nombre-error`). Con `?escena=`, la página arma los de más: no se guarda nada.
  test('con 10 a la venta no hay «Paquete nuevo»: dice por qué y qué hacer', async ({ page }) => {
    await visit(page, `${RUTA}?escena=tope`);
    const main = page.getByRole('main');
    await expect(main.getByText('Hay 10 a la venta, que es el tope. Para vender otro, deja de vender uno.').locator('visible=true')).toHaveCount(1);
    await expect(main.getByRole('button', { name: 'Paquete nuevo' })).toHaveCount(0);
    await revisarAccesibilidad(page);
  });

  test('el nombre: el contador desde la letra 21 y el campo no deja pasar de 30', async ({ page }) => {
    await visit(page, RUTA);
    await page.getByRole('main').getByRole('button', { name: 'Paquete nuevo' }).click();
    const h = page.getByRole('dialog', { name: 'Paquete nuevo' });
    const nombre = h.getByLabel('Nombre', { exact: true });
    await nombre.fill('Promoción de mayo 26');
    await expect(h.getByText(/ de 30$/)).toHaveCount(0);
    await nombre.press('End');
    await nombre.pressSequentially('!');
    await expect(h.getByText('21 de 30')).toBeVisible();
    await nombre.pressSequentially(' y de junio y julio');
    await expect(nombre).toHaveValue('Promoción de mayo 26! y de jun');
    await expect(h.getByText('30 de 30')).toBeVisible();
    await expect(h.getByRole('alert')).toHaveCount(0);
    await expect(h.getByRole('button', { name: 'Escribe su nombre y su precio' })).toBeDisabled();
    await h.getByLabel('Precio').fill('$1,700');
    await expect(h.getByRole('button', { name: 'Guardar promoción de mayo 26! y de jun' })).toBeEnabled();
    // La letra 30 puede ser un emoji; y con 30, una de más en medio no entra ni mueve el cursor.
    await nombre.fill(`${'a'.repeat(29)}\u{1F338}`);
    await expect(nombre).toHaveValue(`${'a'.repeat(29)}\u{1F338}`);
    await nombre.press('Home');
    await nombre.press('ArrowRight');
    await nombre.pressSequentially('b');
    await expect(nombre).toHaveValue(`${'a'.repeat(29)}\u{1F338}`);
    expect(await nombre.evaluate((el: HTMLInputElement) => el.selectionStart)).toBe(1);
    // El teclado que compone la palabra (Android): a media palabra no se corta nada; al terminar, queda en 30.
    await nombre.fill(`${'a'.repeat(24)} mayo`);
    await nombre.press('End');
    const teclado = await page.context().newCDPSession(page);
    for (const text of ['j', 'ju', 'jun']) await teclado.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
    await expect(nombre).toHaveValue(`${'a'.repeat(24)} mayojun`);
    await expect(h.getByText('32 de 30')).toBeVisible();
    await expect(h.getByRole('button', { name: 'Acorta el nombre' })).toBeDisabled();
    await teclado.send('Input.insertText', { text: 'jun' });
    await expect(nombre).toHaveValue(`${'a'.repeat(24)} mayoj`);
    await expect(h.getByText('30 de 30')).toBeVisible();
    await expect(h.getByRole('button', { name: `Guardar ${'a'.repeat(24)} mayoj` })).toBeEnabled();
    await nombre.fill('Promoción de mayo');
    await expect(h.getByText(/ de 30$/)).toHaveCount(0);
  });

  test('un nombre de antes de más de 30 no se bloquea, y si se cambia tiene que caber', async ({ page }) => {
    await visit(page, `${RUTA}?escena=viejo`);
    const h = await abrir(page, 'Promoción de regreso a clases de enero');
    const nombre = h.getByLabel('Nombre', { exact: true });
    const nota = h.getByText('Pasa de 30 letras: en Caja sale cortado.');
    await expect(nombre).toHaveValue('Promoción de regreso a clases de enero');
    await expect(nota).toBeVisible();
    await expect(h.getByText('38 de 30')).toBeVisible();
    await expect(h.getByRole('button', { name: 'Guardar', exact: true })).toBeEnabled();
    await revisarAccesibilidad(page, '[role="dialog"]');

    await nombre.fill('Promoción de regreso a clases enero');
    await expect(h.getByRole('alert')).toHaveText('El nombre va hasta 30 letras.');
    await expect(nota).toHaveCount(0);
    await expect(nombre).toHaveAttribute('aria-invalid', 'true');
    await expect(h.getByRole('button', { name: 'Acorta el nombre' })).toBeDisabled();
    await expect(h.getByRole('button', { name: 'Dejar de vender' })).toHaveCount(0);
    await revisarAccesibilidad(page, '[role="dialog"]');

    await nombre.fill('Promoción de regreso a clases');
    await expect(h.getByRole('alert')).toHaveCount(0);
    await expect(h.getByRole('button', { name: 'Guardar promoción de regreso a clases' })).toBeEnabled();
  });

  test('teclado: Enter abre la hoja, Escape la cierra y el foco regresa', async ({ page }) => {
    await visit(page, RUTA);
    const lapiz = page.getByRole('button', { name: 'Cambiar 12 clases' });
    const boton = (await lapiz.isVisible()) ? lapiz : page.getByRole('main').getByRole('button', { name: /^12 clases/ });
    await boton.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: '12 clases' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(boton).toBeFocused();
  });

  test('si no se pudo cargar: «No se pudo cargar» con «Intentar de nuevo»', async ({ page }) => {
    await visit(page, `${RUTA}?fallar=paquetes`);
    await expect(page.getByRole('heading', { name: 'No se pudo cargar' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Intentar de nuevo' })).toBeVisible();
  });
});

test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });

  test('los ve sin poder cambiarlos', async ({ page }) => {
    await visit(page, RUTA);
    const main = page.getByRole('main');
    await expect(main.getByText('Solo Gerencia los cambia.')).toBeVisible();
    await expect(main.getByRole('button', { name: 'Paquete nuevo' })).toHaveCount(0);
    await expect(main.getByRole('button', { name: /12 clases/ })).toHaveCount(0);
    const enTabla = await main.getByRole('table', { name: 'Paquetes', exact: true }).isVisible();
    await expect(enTabla ? fila(page, '12 clases') : main.getByRole('listitem').filter({ hasText: '12 clases' })).toContainText('$2,100');
    // «Ya no se venden» también, sin botones (crítica 1, F5).
    expect(await noSeVende(page, 'Promoción de enero')).toBe(true);
    await expect(main.getByRole('button', { name: 'Volver a vender' })).toHaveCount(0);
    await expect(main.getByRole('button', { name: /^Cambiar / })).toHaveCount(0);
    await revisarAccesibilidad(page);
  });
});

test.describe('La coach', () => {
  test.use({ storageState: COACH });

  test('no entra', async ({ page }) => {
    await visit(page, RUTA);
    await expect(page.getByRole('heading', { name: 'Esta parte no está en tu cuenta' })).toBeVisible();
  });
});

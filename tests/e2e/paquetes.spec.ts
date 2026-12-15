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
const fila = (page: Page, nombre: string) => page.getByRole('main').getByRole('row', { name: new RegExp(`^${nombre}`) });

/** Lo que una prueba que guarda pudo dejar distinto, de regreso como lo deja e2e-prepare (las demás lo esperan). */
async function regresar(page: Page, nombre: string, v: { precio: string; dias: string; recomendado: boolean }) {
  if ((await fila(page, nombre).getByText('No se vende').count()) > 0) {
    const h = await abrir(page, nombre);
    await h.getByRole('switch', { name: 'Se vende' }).click();
    await expect(h.getByRole('switch', { name: 'Se vende' })).toBeChecked();
    // Sin «No, dejarlo así»: la ✕ arriba es la salida (D-69; crítica 1, 2026-12-15).
    await expect(h.getByRole('button', { name: 'No, dejarlo así' })).toHaveCount(0);
    await h.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(h).toBeHidden();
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
    await expect(page.getByRole('main').getByRole('table')).toBeVisible();
    await regresar(page, '8 clases', { precio: '1,450', dias: '30', recomendado: false });
    await regresar(page, '16 clases', { precio: '2,650', dias: '45', recomendado: false });
    await regresar(page, '12 clases', { precio: '2,100', dias: '30', recomendado: true });
    // El «Prueba …» que una prueba creó y se quedó a la venta (se cayó a la mitad) se deja sin vender: si no, saldría en la
    // app de la alumna y en las hojas que venden (revisión C4, B8).
    const aLaVenta = page.getByRole('main').getByRole('row', { name: /^Prueba \d+/ }).filter({ hasNotText: 'No se vende' });
    for (let n = await aLaVenta.count(); n > 0; n--) {
      const nombre = (await aLaVenta.first().innerText()).match(/^Prueba \d+/)?.[0];
      if (!nombre) break;
      const h = await abrir(page, nombre);
      await h.getByRole('switch', { name: 'Se vende' }).click();
      await h.getByRole('button', { name: 'Sí, dejar de venderlo' }).click();
      await expect(h).toBeHidden();
      await expect(fila(page, nombre)).toContainText('No se vende');
    }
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

  test('crear uno, dejar de venderlo (pregunta antes) y «Deshacer», volver a venderlo y dejarlo sin vender', async ({ page }, info) => {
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

    await abrir(page, nombre);
    await h.getByRole('switch', { name: 'Se vende' }).click();
    await expect(h).toHaveAccessibleName(`¿Dejar de vender ${minuscula(nombre)}?`);
    // Nadie lo tiene: sin los dos números (bloque 13, parte 5).
    await expect(h.getByText('Nadie lo tiene hoy.')).toBeVisible();
    await expect(h.getByText('para usarlo')).toHaveCount(0);
    await h.getByRole('button', { name: 'Sí, dejar de venderlo' }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText(`Listo. ${nombre} ya no se vende.`)).toBeVisible();
    await expect(fila(page, nombre)).toContainText('No se vende');
    // «Deshacer»: se vende otra vez.
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
    await expect(fila(page, nombre)).not.toContainText('No se vende');

    await abrir(page, nombre);
    await h.getByRole('switch', { name: 'Se vende' }).click();
    await h.getByRole('button', { name: 'Sí, dejar de venderlo' }).click();
    await expect(fila(page, nombre)).toContainText('No se vende');
    await abrir(page, nombre);
    await h.getByRole('switch', { name: 'Se vende' }).click();
    await expect(page.getByText(`Listo. ${nombre} se vende otra vez.`)).toBeVisible();
    // La hoja se queda abierta (bloque 13, parte 3).
    await expect(h).toHaveAccessibleName(nombre);
    await expect(h.getByRole('switch', { name: 'Se vende' })).toBeChecked();
    await h.getByRole('switch', { name: 'Se vende' }).click();
    await h.getByRole('button', { name: 'Sí, dejar de venderlo' }).click();
    await expect(fila(page, nombre)).toContainText('No se vende');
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
    await h.getByRole('switch', { name: 'Se vende' }).click();
    await h.getByRole('button', { name: 'Sí, dejar de venderlo' }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText('Listo. 8 clases ya no se vende.')).toBeVisible();
    await expect(fila(page, '8 clases')).toContainText('$1,600');
    await expect(fila(page, '8 clases')).toContainText('No se vende');
    await expect(fila(page, '12 clases')).not.toContainText('El recomendado');
    // Se vende otra vez, con el precio de antes, y la marca vuelve a «12 clases» (revisión C4, M1).
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
    await expect(fila(page, '8 clases')).toContainText('$1,450');
    await expect(fila(page, '8 clases')).not.toContainText('No se vende');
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
    const enTabla = await main.getByRole('table').isVisible();
    await expect(enTabla ? fila(page, '12 clases') : main.getByRole('listitem').filter({ hasText: '12 clases' })).toContainText('$2,100');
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

import { expect, test, type Page, type Request } from '@playwright/test';
import { PUERTO, escribirCodigo, pedirCodigo } from './alumna-helpers';
import { DUENA, RECEPCION, datosAlumnas, enAlumnas, revisarAccesibilidad, visit } from './helpers';

// «Lo que ha pasado», la nota del equipo y «Sus datos» (plan de Alumnas, tarea 8). Lo que guarda va solo en
// computadora y se deja como estaba: las dos corridas comparten la base.
test.use({ storageState: DUENA });

const TITULO = { historial: 'Lo que ha pasado', datos: 'Sus datos' } as const;
const ficha = (page: Page) => page.locator('[data-vista="ficha"]');
const seccion = (page: Page, s: keyof typeof TITULO) => ficha(page).locator(`section[data-seccion="${s}"]`);
const tarjetaNota = (page: Page) => ficha(page).locator('section[data-seccion="nota"]');
/** Una acción de servidor (Next la manda por POST con su encabezado). */
const esAccion = (r: Request) => r.method() === 'POST' && !!r.headers()['next-action'];

async function abrirSeccion(page: Page, alumna: string, s: keyof typeof TITULO) {
  await visit(page, enAlumnas({ alumna }));
  const boton = seccion(page, s).getByRole('button', { name: new RegExp(`^${TITULO[s]}`) });
  await boton.click();
  await expect(boton).toHaveAttribute('aria-expanded', 'true');
  return seccion(page, s);
}

test('«Lo que ha pasado»: quién hizo cada cosa, cómo pagó, el motivo, el número con signo y «Ver los N»', async ({ page }) => {
  const s = await abrirSeccion(page, datosAlumnas().secciones.historial.id, 'historial');
  const renglones = s.getByRole('listitem');
  await expect(renglones).toHaveCount(4);
  const ver = s.getByRole('button', { name: /^Ver los \d+$/ });
  const n = Number((await ver.textContent())?.match(/\d+/)?.[0]);
  expect(n).toBeGreaterThan(4);
  await ver.click();
  await expect(renglones).toHaveCount(n);
  await expect(ver).toHaveCount(0);
  // Como el dibujo (p2-linea.js:158-163): título corto, el número con signo a la derecha y abajo cómo o quién, y cuándo.
  const venta = renglones.filter({ hasText: / le vendió 8 clases/ });
  await expect(venta).toContainText(/\$[\d,]+: \$[\d,]+ en efectivo y \$[\d,]+ con tarjeta · (hoy|ayer|\d+ [a-z]{3})/);
  await expect(venta).toContainText('+8');
  const devuelta = renglones.filter({ hasText: / le regresó una clase/ });
  await expect(devuelta).toContainText(/La del .+ · se enfermó · hoy/);
  await expect(devuelta).toContainText('+1');
  const ajuste = renglones.filter({ hasText: / ajustó lo suyo/ });
  await expect(ajuste).toContainText('Corrección · hoy');
  await expect(ajuste).toContainText('+2');
  await revisarAccesibilidad(page);
});

test('«Lo que ha pasado»: cargando con forma y, si no se pudo leer, «Intentar de nuevo»', async ({ page }) => {
  await visit(page, enAlumnas({ alumna: datosAlumnas().secciones.historial.id }));
  let soltar = () => {};
  const espera = new Promise<void>((r) => (soltar = r));
  // Solo la lectura (la única acción al abrir la sección) se detiene y luego falla; lo demás pasa.
  await page.route('**/*', async (route) => {
    if (!esAccion(route.request())) return route.continue();
    await espera;
    await route.abort();
  });
  const s = seccion(page, 'historial');
  await s.getByRole('button', { name: /^Lo que ha pasado/ }).click();
  await expect(s.getByRole('status')).toHaveText('Cargando…');
  soltar();
  // La lectura no llegó (la red se cortó): el texto del dibujo de lo apartado (grupo B), no el del servidor.
  await expect(s.getByRole('alert')).toHaveText('No se pudo cargar. Revisa tu internet y vuelve a intentar.');
  await page.unrouteAll({ behavior: 'wait' });
  await s.getByRole('button', { name: 'Intentar de nuevo' }).click();
  await expect(s.getByRole('listitem')).toHaveCount(4);
});

test('«Sus datos»: celular con llamar y WhatsApp, correo, cumpleaños y la salud con su permiso', async ({ page }) => {
  const d = datosAlumnas().secciones.datos;
  const s = await abrirSeccion(page, d.id, 'datos');
  const digitos = d.celular.replace(/\D/g, '');
  await expect(s.getByRole('link', { name: `Llamarle a ${d.nombre}` })).toHaveAttribute('href', `tel:+${digitos}`);
  await expect(s.getByRole('link', { name: `Escribirle a ${d.nombre} por WhatsApp` })).toHaveAttribute('href', `https://wa.me/${digitos}`);
  // `llamarA` trae el teléfono como se guarda; la ficha lo enseña sin la lada de México (`displayPhone`, en `renglonesDeSalud`).
  for (const t of [d.correo, d.cumple, d.cuidar, d.llamarA.replace('+52 ', '')]) await expect(s.getByText(t, { exact: true })).toBeVisible();
  await expect(s.getByText('Alumna desde')).toHaveCount(0); // va en la cabecera (tarea 7)
  await expect(s.getByRole('button', { name: 'Corregir sus datos' })).toBeVisible();
  await revisarAccesibilidad(page);
});

test('«Sus datos» de la que no los ha dado: «Sin celular», «Sus datos · Aún no los contesta» y sin ligas', async ({ page }) => {
  const d = datosAlumnas().secciones.faltanDatos; // Paula, la «nueva» de la lista: sin celular ni cumpleaños
  const s = await abrirSeccion(page, d.id, 'datos');
  await expect(s.getByText('Sin celular', { exact: true })).toBeVisible();
  await expect(s.getByText('Aún no los contesta', { exact: true })).toBeVisible();
  await expect(s.getByText('Cumpleaños', { exact: true })).toHaveCount(0);
  await expect(s.getByRole('link', { name: `Llamarle a ${d.nombre}` })).toHaveCount(0);
  await expect(s.getByRole('link', { name: /WhatsApp/ })).toHaveCount(0);
});

// La ficha cerrada con la nota a 1280 × 800 (nada cortado ni encimado, lo último se alcanza bajando) la mide
// `alumnas-ficha.spec.ts` (Sofía trae la nota): aquí no se repite.

test.describe('Recepción (catálogo: `alumnas.datos` y `alumnas.nota`, sin `salud.ver_todas`)', () => {
  test.use({ storageState: RECEPCION });

  test('corrige sus datos y escribe la nota, pero no ve lo de salud', async ({ page }) => {
    const d = datosAlumnas().secciones.datos;
    const s = await abrirSeccion(page, d.id, 'datos');
    await expect(s.getByText('Algo que cuidar')).toHaveCount(0);
    await expect(s.getByText('Si pasa algo, llamar a')).toHaveCount(0);
    await expect(tarjetaNota(page).getByRole('button', { name: /^(Escribir una nota|Cambiar la nota)$/ })).toBeVisible();
    await s.getByRole('button', { name: 'Corregir sus datos' }).click();
    const h = page.getByRole('dialog', { name: 'Corregir sus datos' });
    await expect(h.getByLabel('Correo', { exact: true })).toHaveValue(d.correo);
    await h.getByRole('button', { name: 'Cerrar', exact: true }).click(); // la ✕, sin «Cancelar» (D-69; crítica 1, 2026-12-15)
    await expect(h).toBeHidden();
  });
});

// Las que guardan: comparten la base entre corridas y dejan todo como estaba; un reintento la encontraría a medias.
test.describe('lo que guarda', () => {
  test.describe.configure({ retries: 0 });

  test('la nota: 280 letras con emojis se guarda, 281 no deja y la alumna nunca la ve', async ({ page, browser }, info) => {
    test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.');
    const d = datosAlumnas().secciones.nota;
    await visit(page, enAlumnas({ alumna: d.id }));
    await expect(tarjetaNota(page).getByText('Sin nota todavía.')).toBeVisible();
    await tarjetaNota(page).getByRole('button', { name: 'Escribir una nota' }).click();
    const h = page.getByRole('dialog', { name: `Nota de ${d.nombre}` });
    const campo = h.getByLabel('Solo la ve el equipo');
    // 12 + 10 + 258 = 280 letras (290 en UTF-16: por eso el campo no usa maxLength).
    const texto = 'NOTAPRIVADA ' + '💪'.repeat(10) + 'x'.repeat(258);
    await campo.fill(texto + 'y');
    await expect(h.getByText('Te pasaste por 1 letra')).toBeVisible();
    await expect(campo).toHaveAttribute('aria-invalid', 'true');
    await expect(h.getByRole('button', { name: 'Guardar la nota' })).toBeDisabled();
    await campo.fill(texto);
    await expect(h.getByText('280 de 280')).toBeVisible();
    await expect(h.getByText('Su coach la ve en su clase, para conocerla mejor.')).toBeVisible();
    await h.getByRole('button', { name: 'Guardar la nota' }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText('Listo. Se guardó la nota.')).toBeVisible();
    await expect(tarjetaNota(page).getByText(/^NOTAPRIVADA/)).toBeVisible();
    await expect(tarjetaNota(page).getByRole('button', { name: 'Cambiar la nota' })).toBeVisible();

    // Ella entra a su app con su código: ni lo que ve ni lo que le manda el servidor (el HTML trae también los datos de la
    // página) llevan la nota.
    const suya = await browser.newContext({ baseURL: `http://reservas.localhost:${PUERTO}` });
    const ella = await suya.newPage();
    await ella.goto('/entrar');
    // 30 s: en esta corrida nadie ha pedido un código antes y `next dev` compila ahí la acción (como alumna.setup.ts).
    await pedirCodigo(ella, d.correo, 30_000);
    await escribirCodigo(ella);
    await expect(ella).not.toHaveURL(/\/entrar/);
    for (const ruta of ['/', '/mis-clases', '/cuenta', '/cuenta/datos', `/clase/${d.claseId}`]) {
      await ella.goto(ruta);
      expect(await ella.content(), ruta).not.toContain('NOTAPRIVADA');
    }
    await suya.close();

    // Se deja como estaba: vacía, se borra.
    await tarjetaNota(page).getByRole('button', { name: 'Cambiar la nota' }).click();
    await expect(campo).toHaveValue(texto);
    await campo.fill('');
    // Vacía, el botón dice lo que hará (apartados C).
    await h.getByRole('button', { name: 'Borrar la nota' }).click();
    await expect(page.getByText('Listo. Se borró la nota.')).toBeVisible();
    await expect(tarjetaNota(page).getByText('Sin nota todavía.')).toBeVisible();
  });

  test('corregir sus datos: sin cambios no manda; el correo de otra alumna da el error en el campo; un cambio se guarda', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.');
    const d = datosAlumnas().secciones.datos;
    const otra = datosAlumnas().secciones.conNota;
    const s = await abrirSeccion(page, d.id, 'datos');
    const hoja = page.getByRole('dialog', { name: 'Corregir sus datos' });
    const abrirHoja = async () => {
      await s.getByRole('button', { name: 'Corregir sus datos' }).click();
      await expect(hoja).toBeVisible();
    };
    const guardar = () => hoja.getByRole('button', { name: 'Guardar', exact: true }).click();

    // Sin cambios: «Guardar» cierra sin ir al servidor y sin «Listo».
    const acciones: string[] = [];
    page.on('request', (r) => {
      if (esAccion(r)) acciones.push(r.url());
    });
    await abrirHoja();
    await expect(hoja.getByLabel('Nombre', { exact: true })).toHaveValue(d.nombre);
    await expect(hoja.getByText('Si cambias su correo, le avisamos al de antes.')).toBeVisible();
    await guardar();
    await expect(hoja).toBeHidden();
    expect(acciones).toHaveLength(0);

    // El correo de otra alumna (con mayúsculas: el servidor no las distingue): el error en el campo, solo (D-54).
    await abrirHoja();
    const correo = hoja.getByLabel('Correo', { exact: true });
    await correo.fill(otra.correo.toUpperCase());
    await guardar();
    await expect(hoja.getByText('Ese correo ya es de otra alumna.')).toBeVisible();
    await expect(correo).toHaveAttribute('aria-invalid', 'true');
    await expect(correo).toHaveAttribute('aria-describedby', 'datos-correo-error');
    await expect(hoja.getByText('Si cambias su correo, le avisamos al de antes.')).toHaveCount(0);
    await expect(correo).toHaveValue(otra.correo.toUpperCase());
    await hoja.getByRole('button', { name: 'Cerrar', exact: true }).click(); // la ✕, sin «Cancelar» (D-69; crítica 1, 2026-12-15)
    await expect(hoja).toBeHidden();

    // Un cambio se guarda; la ficha se vuelve a leer (la hoja abre con lo nuevo) y se regresa como estaba.
    await abrirHoja();
    await hoja.getByLabel('Apellido', { exact: true }).fill(`${d.apellido} Prueba`);
    await guardar();
    await expect(hoja).toBeHidden();
    await expect(page.getByText('Listo. Se guardaron sus datos.')).toBeVisible();
    await abrirHoja();
    await expect(hoja.getByLabel('Apellido', { exact: true })).toHaveValue(`${d.apellido} Prueba`);
    await hoja.getByLabel('Apellido', { exact: true }).fill(d.apellido);
    await guardar();
    await expect(hoja).toBeHidden();
  });
});

// Falla 3 de la primera crítica del panel (2026-12-15): en computadora, con «Lo que ha pasado» abierto, la rueda sobre la ficha
// la baja hasta su final y luego pasa a la página, que la sube hasta pegarla arriba: el final de la ficha queda a la vista.
// Con `overscroll-contain` la rueda se quedaba en la ficha y su final seguía bajo la orilla de la ventana.
test('computadora: con «Lo que ha pasado» abierto, la rueda sobre la ficha lleva hasta su final', async ({ page }, info) => {
  test.skip(info.project.name !== 'computadora', 'La ficha va junto a la lista solo en computadora');
  await page.setViewportSize({ width: 1280, height: 720 });
  const s = await abrirSeccion(page, datosAlumnas().secciones.historial.id, 'historial');
  await expect(s.getByRole('listitem')).toHaveCount(4);
  const columna = page.locator('[data-columna="ficha"]');
  const caja = (await columna.boundingBox())!;
  await page.mouse.move(caja.x + caja.width / 2, caja.y + 200);
  // De a poco, como una rueda de verdad: un solo salto grande no prueba que la rueda pase de la ficha a la página.
  for (let i = 0; i < 15; i++) {
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(60);
  }
  await expect
    .poll(() => columna.evaluate((f) => ({ alFinal: f.scrollTop >= f.scrollHeight - f.clientHeight - 1, aLaVista: f.getBoundingClientRect().bottom <= innerHeight })))
    .toEqual({ alFinal: true, aLaVista: true });
});

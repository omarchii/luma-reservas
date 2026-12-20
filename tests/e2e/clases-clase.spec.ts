import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { CLASES_E2E, COACH_CLASES, DUENA, RECEPCION, datosClases, enClases, nadaCortado, reload, revisarAccesibilidad, visit, yaEntro } from './helpers';

// Una clase y pasar lista (plan de Hoy y Clases, B5), con los datos de B2 (`datosClases`).
const clase = (page: Page) => page.locator('[data-vista="clase"]');
/** «Clara C.», como `nombreCorto` (el nombre y la inicial del primer apellido). */
const corto = (n: string) => {
  const [nombre, apellido = ''] = n.split(' ');
  return apellido ? `${nombre} ${apellido.charAt(0)}.` : nombre;
};
const A = CLASES_E2E.alumnas;
const renglon = (page: Page, alumna: string) => clase(page).getByRole('listitem').filter({ hasText: corto(alumna) });
/** Una opción de su pista «Llegó | Faltó». */
const enSuPista = (page: Page, alumna: string, marca: 'Llegó' | 'Faltó') => clase(page).getByRole('radiogroup', { name: `Marca de ${corto(alumna)}` }).getByRole('radio', { name: marca });
/** Toca esa opción y espera a que el servidor conteste: la marca se ve antes de guardarse. */
async function marcar(page: Page, alumna: string, marca: 'Llegó' | 'Faltó') {
  const guardada = page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/panel/clases');
  await enSuPista(page, alumna, marca).click();
  expect((await guardada).ok()).toBe(true);
  await expect(enSuPista(page, alumna, marca)).toBeChecked();
}
/** La pantalla se volvió a leer sola (`router.refresh`). */
/** La respuesta de la acción que guarda la marca (`pasarListaAction`): la marca se pinta antes (`useOptimistic`), así que
 * recargar sin esperarla lee la base de antes, y el guardado entra después (corrida 49435412669). */
const marcaGuardada = (page: Page, marca: 'llego' | 'sin_marcar') =>
  page.waitForResponse((r) => r.request().method() === 'POST' && !!r.request().headers()['next-action'] && !!r.request().postData()?.includes(`"mark":"${marca}"`));

const relectura = (page: Page) =>
  page.waitForResponse((r) => r.request().method() === 'GET' && !!r.request().headers().rsc && !r.request().headers()['next-router-prefetch'] && new URL(r.url()).pathname === '/panel/clases');

/** Abre los tres puntos, lee sus opciones y los cierra: en computadora, el menú chico; en celular, la hoja que sube (p1-linea.js:98-114). */
async function tresPuntos(page: Page, info: TestInfo, etiqueta: string) {
  await clase(page).getByRole('button', { name: 'Más opciones de la clase' }).click();
  if (info.project.name === 'computadora') {
    const opciones = page.getByRole('menuitem');
    await expect(opciones.first()).toBeVisible();
    const textos = await opciones.allTextContents();
    await page.keyboard.press('Escape');
    await expect(opciones).toHaveCount(0);
    return textos;
  }
  // «La clase de las 8:00 AM» («de la 1:00 PM»).
  const hoja = page.getByRole('dialog', { name: new RegExp(`^La clase de las? ${etiqueta}$`) });
  await expect(hoja).toBeVisible();
  const cerrar = hoja.getByRole('button', { name: 'Cerrar' });
  await expect(cerrar).toHaveCount(1); // solo la ✕
  expect(await hoja.evaluate((h) => h.contains(document.activeElement)), 'el foco entra a la hoja').toBe(true);
  const textos = (await hoja.getByRole('button').allTextContents()).filter((s) => s && s !== 'Cerrar');
  await cerrar.click();
  await expect(hoja).toHaveCount(0);
  return textos;
}

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });

  test('la lista: sus alumnas, la marca, la nota, la salud y los tres puntos', async ({ page }, info) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
    await expect(clase(page).getByRole('heading', { level: 2 })).toHaveText(d.lista.etiqueta);
    for (const n of [A.llego, A.sinMarcar, A.otra, A.conSalud]) await expect(clase(page).getByText(corto(n), { exact: true })).toBeVisible();
    await expect(clase(page).getByRole('listitem').filter({ hasText: corto(A.llego) })).toContainText('Llegó');
    await expect(clase(page).getByText(CLASES_E2E.nota)).toBeVisible();
    // De la salud, solo que hay algo; qué es sale al tocarla (decisión del usuario, 2026-12-11).
    await expect(renglon(page, A.conSalud)).toContainText('Algo que cuidar');
    await expect(clase(page).getByText(CLASES_E2E.salud)).toHaveCount(0);
    // Ya empezó: no se mueve a otra hora.
    const opciones = await tresPuntos(page, info, d.lista.etiqueta);
    expect(opciones).toEqual(['Cambiar de coach', 'Cancelar la clase']);
    // Gerencia no da esta clase: ve la marca, no la pone.
    await expect(clase(page).getByRole('button', { name: /^Marcar a / })).toHaveCount(0);
    if (info.project.name === 'computadora') await expect(page.locator('[data-vista="dia"]')).toBeVisible();
    else await expect(page.locator('[data-vista="dia"]')).toBeHidden();
    await revisarAccesibilidad(page);
  });

  test('los tres puntos de una clase que aún no empieza', async ({ page }, info) => {
    const c = datosClases().reservar.libre;
    await visit(page, enClases({ dia: c.dia, clase: c.id }));
    expect(await tresPuntos(page, info, c.etiqueta)).toEqual(['Cambiar de coach', 'Mover la clase', 'Cancelar la clase']);
  });

  test('vacía, cancelada y sin poder leer', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.cerradoTarde.dia, clase: d.cerradoTarde.vacia.id }));
    await expect(clase(page).getByText('Nadie ha reservado esta clase.')).toBeVisible();
    await visit(page, enClases({ dia: d.cerradoTarde.dia, clase: d.cerradoTarde.cancelada.id }));
    await expect(clase(page).getByText('La canceló Ximena')).toBeVisible();
    // La hora grande, tachada como la tarjeta (decisión del usuario del 2026-12-12): apagada con el color (.6), no con
    // `opacity`, y la raya de 1.5 en carbón entero.
    const hora = clase(page).getByRole('heading', { level: 2 }).filter({ visible: true });
    await expect(hora).toHaveCSS('opacity', '1');
    await expect(hora).toHaveCSS('color', /[/,] 0\.6\)$/);
    await expect(hora).toHaveCSS('text-decoration-line', 'line-through');
    await expect(hora).toHaveCSS('text-decoration-thickness', '1.5px');
    await expect(hora).toHaveCSS('text-decoration-color', 'rgb(44, 44, 44)');
    await expect(clase(page).getByRole('button', { name: 'Más opciones de la clase' })).toHaveCount(0);
    await visit(page, `${enClases({ dia: d.lista.dia, clase: d.lista.id })}&fallar=clase`);
    await expect(clase(page).getByRole('alert')).toContainText('No pudimos cargar la lista');
  });

  test('corregir la lista de una clase que ya pasó', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Solo en computadora.');
    const d = datosClases();
    await visit(page, enClases({ dia: d.pasado.dia, clase: d.pasado.ocho.id }));
    await clase(page).getByRole('button', { name: 'Corregir la lista' }).click();
    const nora = clase(page).getByRole('listitem').filter({ hasText: corto(A.pasadoFalto) });
    await expect(nora.getByRole('radio', { name: 'Faltó' })).toBeChecked();
    // No cambia ninguna marca (regla 10 de los datos): B6 compara la semana pasada contra `pasado.semana`.
    await clase(page).getByRole('button', { name: 'Listo' }).click();
    await expect(clase(page).getByRole('radio')).toHaveCount(0);
  });

  test('corregir una marca: se queda al recargar; todo queda como estaba', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.');
    const c = datosClases().terminada;
    await visit(page, enClases({ dia: c.dia, clase: c.id }));
    const corregir = clase(page).getByRole('button', { name: 'Corregir la lista' });
    await expect(renglon(page, A.porCorregir)).toContainText('Llegó');
    await corregir.click();
    await marcar(page, A.porCorregir, 'Faltó');
    await reload(page);
    await expect(renglon(page, A.porCorregir)).toContainText('Faltó');
    await corregir.click();
    await marcar(page, A.porCorregir, 'Llegó');
    await clase(page).getByRole('button', { name: 'Listo' }).click();
    await expect(renglon(page, A.porCorregir)).toContainText('Llegó');
  });

  test('salir con la nota a medias pregunta: «Cancelar» la conserva; al salir, cada camino lleva a lo suyo', async ({ page }, info) => {
    const { libre, otra: llena } = datosClases().entra;
    const pc = info.project.name === 'computadora';
    const tarjeta = (id: string) => page.locator(`[data-vista="dia"] a[href$="clase=${id}"]`);
    const campo = clase(page).getByRole('textbox', { name: 'Nota para el equipo' });
    const pregunta = page.getByRole('alertdialog', { name: '¿Salir sin guardar?' });
    const cerrar = () => (pc ? page.getByRole('navigation', { name: 'Dónde estás' }).getByRole('link', { name: 'Clases', exact: true }) : page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' })).click();
    /** Pregunta, y «Cancelar» deja todo como estaba. */
    const seQueda = async () => {
      await expect(pregunta).toBeVisible();
      await pregunta.getByRole('button', { name: 'Cancelar' }).click();
      await expect(pregunta).toHaveCount(0);
      await expect(clase(page)).toHaveAttribute('data-clase', libre.id);
      await expect(campo).toHaveValue('A medias');
    };
    const abrirConNota = async () => {
      await tarjeta(libre.id).click();
      await clase(page).getByRole('button', { name: 'Dejar una nota para el equipo' }).click();
      await campo.fill('A medias');
    };
    await visit(page, enClases({ dia: libre.dia }));
    await abrirConNota();
    await cerrar();
    await seQueda();
    if (pc) {
      await tarjeta(llena.id).click();
      await seQueda();
      const dias = page.getByRole('navigation', { name: 'Días de esta semana' }).getByRole('link');
      await dias.and(page.locator(':not([aria-current="date"])')).first().click();
      await seQueda();
      // A otra clase: la abre en su lugar, y Atrás deja el día (no la de antes).
      await tarjeta(llena.id).click();
      await pregunta.getByRole('button', { name: 'Salir sin guardar' }).click();
      await expect(clase(page)).toHaveAttribute('data-clase', llena.id);
      await page.goBack();
      await expect(clase(page)).toHaveCount(0);
      await expect(page).toHaveURL(new RegExp(`dia=${libre.dia}$`));
      await abrirConNota();
    }
    await cerrar();
    await pregunta.getByRole('button', { name: 'Salir sin guardar' }).click();
    await expect(clase(page)).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`dia=${libre.dia}$`));
    await expect(tarjeta(libre.id)).toBeVisible();
  });

  test('si falla volver a leer la clase, se quedan la lista y la nota a medias', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Un tamaño basta.');
    const { libre } = datosClases().reservar;
    await visit(page, enClases({ dia: libre.dia, clase: libre.id }));
    await clase(page).getByRole('button', { name: 'Dejar una nota para el equipo' }).click();
    const campo = clase(page).getByRole('textbox', { name: 'Nota para el equipo' });
    await campo.fill('A medias');
    // La siguiente lectura contesta con la clase caída (`fallar=clase`, solo en pruebas).
    await page.route(/\/panel\/clases\?/, (route) => (route.request().method() === 'GET' ? route.continue({ url: `${route.request().url()}&fallar=clase` }) : route.fallback()));
    const leida = relectura(page);
    await page.evaluate(() => (window as unknown as { next: { router: { refresh: () => void } } }).next.router.refresh());
    expect(await (await leida).text()).toContain('No pudimos cargar esto.');
    await page.waitForLoadState('networkidle');
    await expect(campo).toHaveValue('A medias');
    await expect(clase(page).getByRole('alert')).toHaveCount(0);
    await expect(clase(page).getByRole('heading', { level: 2 })).toHaveText(libre.etiqueta);
  });

  test('«Reservar por una alumna» en la de hoy ya empezada abre «Llegó sin reserva»; en otro día, el reservar de siempre', async ({ page }) => {
    // Alumnas 15: `ENTRADAS_ALUMNAS.LlegoSinReserva` ya existe. En una clase de hoy sin terminar el botón sale aunque la reserva
    // ya cerró (`recibir`, cambio aceptado 25) y abre «Llegó sin reserva»; aquí solo se abre y se cierra (lo que guarda lo prueba
    // clases-alumnas.spec.ts). En otro día, el reservar de siempre (B9 prueba la hoja que abre).
    const d = datosClases();
    await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
    await expect(clase(page).getByRole('heading', { level: 2 })).toHaveText(d.lista.etiqueta);
    await clase(page).getByRole('button', { name: 'Reservar por una alumna' }).click();
    await expect(page.getByRole('dialog', { name: 'Reservar por una alumna' }).getByRole('searchbox', { name: '¿Para quién?' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await visit(page, enClases({ dia: d.reservar.dia, clase: d.reservar.libre.id }));
    await expect(clase(page).getByRole('button', { name: 'Reservar por una alumna' })).toBeVisible();
  });

  test('la salud de una clase de hace más de 2 días sí la ve (`salud.ver_todas`)', async ({ page }) => {
    const s = datosClases().pasado.saludPasada;
    await visit(page, enClases({ dia: s.dia, clase: s.clase }));
    await expect(renglon(page, CLASES_E2E.saludPasada.alumna)).toContainText('Algo que cuidar');
  });

  test('donde la clase toma el lugar del día, abre desde arriba y al cerrarla el día regresa a donde estaba', async ({ page }, info) => {
    const d = datosClases();
    if (info.project.name === 'computadora') await page.setViewportSize({ width: 1024, height: 400 });
    else await page.setViewportSize({ width: 390, height: 400 });
    const { libre } = d.entra;
    await visit(page, enClases({ dia: libre.dia }));
    const y = () => page.evaluate(() => Math.round(window.scrollY));
    const abrir = async () => {
      const tarjeta = page.locator(`[data-vista="dia"] a[href*="clase=${libre.id}"]`);
      await page.evaluate(() => window.scrollTo(0, 120));
      const iba = await y();
      expect(iba).toBeGreaterThan(40);
      await tarjeta.evaluate((el: HTMLElement) => el.click()); // sin que Playwright mueva la página para alcanzarla
      await expect(clase(page)).toHaveAttribute('data-clase', libre.id);
      await expect.poll(y).toBe(0);
      return iba;
    };
    const iba = await abrir();
    await page.evaluate(() => window.scrollTo(0, 200));
    if (info.project.name === 'telefono') await page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' }).click();
    else await page.getByRole('navigation', { name: 'Dónde estás' }).getByRole('link', { name: 'Clases', exact: true }).click();
    await expect(clase(page)).toHaveCount(0);
    await expect.poll(y).toBe(iba);
    // Igual con el botón Atrás del navegador.
    const otra = await abrir();
    await page.goBack();
    await expect(clase(page)).toHaveCount(0);
    await expect.poll(y).toBe(otra);
  });

  for (const letra of ['normal', 'grande', 'mas-grande'] as const)
    test(`nada cortado, encimado ni tapado en la clase, con la letra «${letra}»`, async ({ page }, info) => {
      const d = datosClases();
      const anchos = info.project.name === 'telefono' ? [320, 390, 768] : [1024, 1280, 1440];
      for (const [ruta, corregir] of [
        [enClases({ dia: d.lista.dia, clase: d.lista.id }), false],
        [enClases({ dia: d.pasado.dia, clase: d.pasado.ocho.id }), true],
        [enClases({ dia: d.cerradoTarde.dia, clase: d.cerradoTarde.vacia.id }), false],
        [enClases({ dia: d.cerradoTarde.dia, clase: d.cerradoTarde.cancelada.id }), false],
      ] as const) {
        await visit(page, ruta);
        await page.evaluate((l) => document.documentElement.setAttribute('data-letra', l), letra);
        if (corregir) await clase(page).getByRole('button', { name: 'Corregir la lista' }).click();
        await yaEntro(page);
        for (const width of anchos) {
          await page.setViewportSize({ width, height: 900 });
          await nadaCortado(clase(page), 'a, button, p, h1, h2, li, header');
        }
      }
    });

  test('«Ver como» Recepción: la lista sin la salud (spec 3)', async ({ page }, info) => {
    // La cookie de «Ver como» es de cada pestaña de prueba; basta un tamaño (como reservas-2:tests/e2e/cuenta.spec.ts:95-110).
    test.skip(info.project.name !== 'computadora', 'Solo computadora.');
    const d = datosClases();
    const quien = CLASES_E2E.recepcion.nombre;
    await visit(page, '/panel/usuarios');
    await page.getByRole('link', { name: new RegExp(quien) }).click();
    await page.getByRole('button', { name: `Ver el panel como ${quien}` }).click();
    await expect(page).toHaveURL(/\/panel$/);
    const banner = page.getByRole('region', { name: 'Ver como' });
    try {
      await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
      await expect(clase(page).getByText(corto(A.conSalud), { exact: true })).toBeVisible();
      await expect(clase(page).getByText('Algo que cuidar')).toHaveCount(0);
    } finally {
      await banner.getByRole('button', { name: 'Volver a mi panel' }).click();
      await expect(banner).toHaveCount(0);
    }
  });
});

test.describe('Coach de Clases', () => {
  test.use({ storageState: COACH_CLASES });

  test('la lista de una clase suya que empieza en más de 30 minutos no se marca aún (`listaAbreMinutos`)', async ({ page }) => {
    // `listaCerrada` (B2): una clase de Angelia a las 8:00 AM en un día lejano, con Tania.
    const d = datosClases();
    await visit(page, enClases({ dia: d.listaCerrada.dia, clase: d.listaCerrada.id }));
    await expect(clase(page).getByText(corto(A.listaCerrada), { exact: true })).toBeVisible();
    await expect(clase(page).getByRole('button', { name: /^Marcar a / })).toHaveCount(0);
  });

  test('no ve la salud de una clase suya de hace más de 2 días (`saludDiasAtras`)', async ({ page }) => {
    const s = datosClases().pasado.saludPasada;
    await visit(page, enClases({ dia: s.dia, clase: s.clase }));
    await expect(clase(page).getByText(corto(CLASES_E2E.saludPasada.alumna), { exact: true })).toBeVisible();
    await expect(clase(page).getByText('Algo que cuidar')).toHaveCount(0);
  });

  test('con la clase terminada marca con «Llegó | Faltó»; sin respuesta o sin red, la lista acaba diciendo lo que sí quedó', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.');
    const c = datosClases().terminada;
    const aviso = page.getByText('No pudimos conectar. Revisa tu internet e intenta de nuevo.').first();
    const vera = (marca: 'Llegó' | 'Faltó') => enSuPista(page, A.terminada, marca);
    await visit(page, enClases({ dia: c.dia, clase: c.id }));
    await expect(clase(page).getByText('Ya terminó').filter({ visible: true })).toHaveCount(1);
    await expect(clase(page).getByRole('button', { name: /^Marcar a |^Corregir la lista$/ })).toHaveCount(0);
    // A Vera le falta su marca, aunque el reloj ya cerró la clase: solo cuenta Zulma.
    await expect(vera('Llegó')).not.toBeChecked();
    await expect(vera('Faltó')).not.toBeChecked();
    await expect(clase(page).getByText('1 de 2')).toBeVisible();
    await marcar(page, A.terminada, 'Faltó');
    await reload(page);
    await expect(vera('Faltó')).toBeChecked();
    await expect(clase(page).getByText('1 de 2')).toBeVisible();

    // Se guardó, pero la respuesta no llegó: avisa, vuelve a leer y se queda en «Llegó».
    await page.route(/\/panel\/clases/, async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      await route.fetch();
      await route.abort();
    });
    let leida = relectura(page);
    await vera('Llegó').click();
    await expect(aviso).toBeVisible();
    await leida;
    await page.waitForLoadState('networkidle');
    await expect(vera('Llegó')).toBeChecked();
    await page.unrouteAll();

    // Sin red no se guardó: regresa a lo que había, y al volver la red se lee otra vez.
    let sinRespuesta = page.waitForEvent('requestfailed', (r) => r.url().endsWith('/api/salud'));
    await page.context().setOffline(true);
    await vera('Faltó').click();
    await expect(aviso).toBeVisible();
    await sinRespuesta;
    await expect(vera('Llegó')).toBeChecked();
    leida = relectura(page);
    await page.context().setOffline(false);
    await leida;
    await expect(vera('Llegó')).toBeChecked();
    await expect(clase(page).getByText('2 de 2')).toBeVisible();

    // Con wifi sin salida (`navigator.onLine` sigue en verdadero) no se arriesga la pantalla: ni la lista ni la nota a medias
    // se van, y no se vuelve a leer hasta que el servidor conteste.
    await clase(page).getByRole('button', { name: 'Dejar una nota para el equipo' }).click();
    const campo = clase(page).getByRole('textbox', { name: 'Nota para el equipo' });
    await campo.fill('A medias');
    let lecturas = 0;
    page.on('request', (r) => {
      if (r.method() === 'GET' && new URL(r.url()).pathname === '/panel/clases') lecturas += 1;
    });
    await page.route('**/*', (route) => route.abort());
    sinRespuesta = page.waitForEvent('requestfailed', (r) => r.url().endsWith('/api/salud'));
    await vera('Faltó').click();
    await sinRespuesta;
    expect(await page.evaluate(() => navigator.onLine)).toBe(true);
    await expect(vera('Llegó')).toBeChecked();
    // El aviso de que volvió la red llega antes que la red.
    sinRespuesta = page.waitForEvent('requestfailed', (r) => r.url().endsWith('/api/salud'));
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await sinRespuesta;
    await expect(campo).toHaveValue('A medias');
    expect(lecturas).toBe(0);
    await page.unrouteAll();
    leida = relectura(page);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await leida;
    await expect(vera('Llegó')).toBeChecked();
    await expect(campo).toHaveValue('A medias');
  });

  test('pasa lista y deja la nota; todo queda como estaba', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.');
    const d = datosClases();
    await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
    await expect(renglon(page, A.conSalud)).toContainText('Algo que cuidar');
    await expect(clase(page).getByRole('button', { name: 'Más opciones de la clase' })).toHaveCount(0);
    const marca = clase(page).getByRole('button', { name: `Marcar a ${corto(A.sinMarcar)}: llegó` });
    if (info.retry) {
      // Un intento anterior pudo quedarse a medias con la marca o la nota guardadas: se dejan como al principio.
      if ((await marca.getAttribute('aria-pressed')) === 'true') {
        const quitada = marcaGuardada(page, 'sin_marcar');
        await marca.click();
        await quitada;
      }
      const otraNota = clase(page).getByRole('button', { name: 'Prueba de nota.' });
      if (await otraNota.count()) {
        await otraNota.click();
        await clase(page).getByRole('textbox', { name: 'Nota para el equipo' }).fill(CLASES_E2E.nota);
        await clase(page).getByRole('button', { name: 'Guardar' }).click();
        await expect(clase(page).getByRole('button', { name: CLASES_E2E.nota })).toBeVisible();
      }
      await reload(page);
    }
    await expect(marca).toHaveAttribute('aria-pressed', 'false');
    const lugares = () => clase(page).getByRole('listitem').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    // La clase entra subiendo 8 px (`.rise`, D-47): medida a media entrada, todos los renglones «se movían» 2 px sin que la
    // marca los tocara (CI 49516065908, a 0.37 s de hidratar). Se mide ya quieta.
    await clase(page).evaluate((el) =>
      Promise.all(el.getAnimations({ subtree: true }).filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished.catch(() => null))),
    );
    const antes = await lugares();
    let guardada = marcaGuardada(page, 'llego');
    await marca.click();
    await expect(marca).toHaveAttribute('aria-pressed', 'true');
    expect(await lugares()).toEqual(antes); // al marcar no se mueve ningún renglón
    await expect(clase(page).getByText('2 de 4')).toBeVisible(); // Clara y ella: la cuenta de arriba va con la marca
    await guardada; // se pinta antes de guardarse: recargar antes leería la base de antes
    await page.reload();
    await expect(marca).toHaveAttribute('aria-pressed', 'true');
    guardada = marcaGuardada(page, 'sin_marcar');
    await marca.click();
    await expect(marca).toHaveAttribute('aria-pressed', 'false');
    await guardada;

    await clase(page).getByRole('button', { name: CLASES_E2E.nota }).click();
    await expect(clase(page).getByText('No escribas datos de salud aquí')).toBeVisible();
    const campo = clase(page).getByRole('textbox', { name: 'Nota para el equipo' });
    await campo.fill('x'.repeat(150));
    await expect(campo).toHaveValue('x'.repeat(140));
    await expect(clase(page).getByText('140 de 140')).toBeVisible();
    await campo.fill('💪'.repeat(140));
    await expect(clase(page).getByText('140 de 140')).toBeVisible(); // en letras, como el servidor (no 280)
    await campo.fill('Prueba de nota.');
    await clase(page).getByRole('button', { name: 'Guardar' }).click();
    await expect(clase(page).getByRole('button', { name: 'Prueba de nota.' })).toBeVisible();
    await clase(page).getByRole('button', { name: 'Prueba de nota.' }).click();
    await clase(page).getByRole('textbox', { name: 'Nota para el equipo' }).fill(CLASES_E2E.nota);
    await clase(page).getByRole('button', { name: 'Guardar' }).click();
    await expect(clase(page).getByRole('button', { name: CLASES_E2E.nota })).toBeVisible();
  });
});

test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });
  test('ve la lista sin marcar ni salud; la nota sí', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
    await expect(clase(page).getByText(corto(A.conSalud), { exact: true })).toBeVisible();
    await expect(clase(page).getByText('Algo que cuidar')).toHaveCount(0);
    await expect(clase(page).getByRole('button', { name: /^Marcar a / })).toHaveCount(0);
    await expect(clase(page).getByRole('button', { name: CLASES_E2E.nota })).toBeVisible();
  });
});

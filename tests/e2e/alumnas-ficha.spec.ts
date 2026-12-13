import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { COACH_CLASES, DUENA, RECEPCION, datosAlumnas, enAlumnas, revisarAccesibilidad, visit } from './helpers';

const ficha = (page: Page) => page.locator('[data-vista="ficha"]');
/** La columna de la derecha de `AlumnasVista` (tarea 5): la `aside` «La ficha», la que se queda fija y baja por su cuenta. */
const columna = (page: Page) => page.getByRole('complementary', { name: 'La ficha' });
const seccion = (page: Page, titulo: string) => ficha(page).getByRole('button', { name: new RegExp(`^${titulo}`) });
const soloPc = (info: TestInfo) => test.skip(info.project.name !== 'computadora', 'Solo computadora');
const soloCel = (info: TestInfo) => test.skip(info.project.name !== 'telefono', 'Solo celular');

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });

  test('abre con las tres secciones cerradas y se abre una a la vez', async ({ page }) => {
    const { completa } = datosAlumnas().ficha;
    await visit(page, enAlumnas({ alumna: completa.id }));
    await expect(ficha(page).getByRole('heading', { name: completa.nombre })).toBeVisible();
    for (const t of ['Sus clases', 'Lo que ha pasado', 'Sus datos']) await expect(seccion(page, t)).toHaveAttribute('aria-expanded', 'false');
    await seccion(page, 'Sus clases').click();
    await expect(seccion(page, 'Sus clases')).toHaveAttribute('aria-expanded', 'true');
    await seccion(page, 'Sus datos').click();
    await expect(seccion(page, 'Sus datos')).toHaveAttribute('aria-expanded', 'true');
    await expect(seccion(page, 'Sus clases')).toHaveAttribute('aria-expanded', 'false');
    await revisarAccesibilidad(page);
  });

  test('su paquete en círculos, lo que espera en fila y las tres acciones', async ({ page }) => {
    const { completa } = datosAlumnas().ficha;
    await visit(page, enAlumnas({ alumna: completa.id }));
    await expect(ficha(page).getByText('Su paquete · 8 clases')).toBeVisible();
    await expect(ficha(page).getByRole('heading', { name: 'Le quedan 3' })).toBeVisible();
    await expect(ficha(page).getByRole('group', { name: 'Sus 8 clases, una por círculo' })).toBeVisible();
    await expect(ficha(page).getByRole('button', { name: 'Clase perdida. Devolvérsela' })).toHaveCount(2);
    await expect(ficha(page).getByText('Clase perdida: tócala para devolvérsela.')).toBeVisible();
    await expect(ficha(page).getByText(`Después sigue: ${completa.fila}. Empieza al acabarse este.`)).toBeVisible();
    for (const a of ['Reservarle', 'Vender paquete', 'Ajustar']) await expect(ficha(page).getByRole('button', { name: a, exact: true })).toBeVisible();
  });

  test('«Sus clases»: cuatro, «Ver las 5», «Cambiarla» en la reservada y «Devolver» en las perdidas', async ({ page }) => {
    const { completa } = datosAlumnas().ficha;
    await visit(page, enAlumnas({ alumna: completa.id }));
    await seccion(page, 'Sus clases').click();
    const renglones = ficha(page).locator('[data-seccion="clases"] li');
    await expect(renglones).toHaveCount(4);
    // Su clase de las 7:00 AM es «mañana» del día en que se prepararon los datos: si la prueba corre ya al día siguiente de
    // Cancún, es «Hoy» y queda a menos de las horas de la regla para cambiarla (el servidor decide `puedeCambiar`). Con
    // «Mañana», «Cambiarla» sale siempre (la preparación lo comprueba, `cambiablesA`); con «Hoy», a lo más una vez.
    await expect(renglones.first()).toContainText(/(Hoy|Mañana), 7:00 AM/);
    const esManana = (await renglones.first().textContent())?.includes('Mañana');
    const cambiarla = ficha(page).getByRole('button', { name: 'Cambiarla' });
    if (esManana) await expect(cambiarla).toHaveCount(1);
    else expect(await cambiarla.count()).toBeLessThanOrEqual(1);
    await expect(renglones.first()).toContainText('lugar 1'); // Sofía va en el primer reformer (tarea 5)
    await ficha(page).getByRole('button', { name: 'Ver las 5' }).click();
    await expect(renglones).toHaveCount(5);
    await expect(ficha(page).locator('[data-seccion="clases"] [data-booking]')).toHaveCount(5); // la marca que buscan la 10 y la 12
    await expect(ficha(page).getByRole('button', { name: 'Devolver', exact: true })).toHaveCount(2);
    await expect(ficha(page).getByRole('button', { name: 'Ver las 5' })).toHaveCount(0);
  });

  test('el Ilimitado y la que no tiene nada', async ({ page }) => {
    const { ilimitado, sinNada } = datosAlumnas().ficha;
    await visit(page, enAlumnas({ alumna: ilimitado.id }));
    await expect(ficha(page).getByRole('heading', { name: 'Sin tope de clases' })).toBeVisible();
    await expect(ficha(page).getByRole('group', { name: /una por círculo/ })).toHaveCount(0);
    await visit(page, enAlumnas({ alumna: sinNada.id }));
    await expect(seccion(page, 'Sus clases')).toContainText('Todavía no reserva');
    // Sin paquete: «Aún sin paquete», sin círculos ni renglón (apartados A, `a-sin`, aprobado el 2026-12-12), ni «Ajustar».
    const tarjeta = ficha(page).getByRole('region', { name: 'Su paquete' });
    await expect(tarjeta.getByRole('heading', { name: 'Aún sin paquete' })).toBeVisible();
    await expect(tarjeta.getByRole('group', { name: /una por círculo/ })).toHaveCount(0);
    await expect(ficha(page).getByRole('button', { name: 'Ajustar' })).toHaveCount(0);
    await seccion(page, 'Sus clases').click();
    await expect(ficha(page).getByText('Todavía no reserva ninguna clase.')).toBeVisible();
  });

  test('«Reservarle» abre reservar con ella ya elegida', async ({ page }) => {
    const { completa } = datosAlumnas().ficha;
    await visit(page, enAlumnas({ alumna: completa.id }));
    await ficha(page).getByRole('button', { name: 'Reservarle', exact: true }).click();
    const hoja = page.getByRole('dialog'); // su título lo cambia A8 en cada paso (`CambiaEncabezado`)
    await expect(hoja).toBeVisible();
    await expect(hoja.getByRole('searchbox', { name: '¿Para quién?' })).toHaveCount(0);
    await expect(hoja.getByRole('button', { name: 'El día siguiente' })).toBeVisible();
  });

  test('error al abrir su ficha', async ({ page }) => {
    const { completa } = datosAlumnas().ficha;
    await visit(page, `${enAlumnas({ alumna: completa.id })}&fallar=ficha`);
    await expect(ficha(page).getByRole('heading', { name: 'No pudimos abrir su ficha' })).toBeVisible();
    await expect(ficha(page).getByRole('button', { name: 'Intentar de nuevo' })).toBeVisible();
  });

  test('abrir su ficha por su dirección (desde una clase, un aviso o una liga) la guarda entre las últimas del aparato', async ({ page }) => {
    const { ilimitado } = datosAlumnas().ficha;
    await visit(page, enAlumnas({ alumna: ilimitado.id }));
    await expect(ficha(page).getByRole('heading', { name: ilimitado.nombre })).toBeVisible();
    // `ULTIMAS_KEY` de A4 (`src/lib/panel/ultimas-alumnas.ts`): guarda solo el id, el nombre y el apellido.
    await expect.poll(() => page.evaluate(() => localStorage.getItem('luma_ultimas_alumnas') ?? '')).toContain(ilimitado.id);
  });

  test('computadora: junto a la lista, «Alumnas › Nombre» y tocar «Alumnas» la cierra', async ({ page }, info) => {
    soloPc(info);
    const { completa } = datosAlumnas().ficha;
    await page.setViewportSize({ width: 1280, height: 800 });
    await visit(page, enAlumnas({ alumna: completa.id }));
    await expect(page.locator('[data-vista="lista"]')).toBeVisible();
    const migas = page.getByRole('navigation', { name: /dónde estás/i });
    await expect(migas).toContainText(completa.nombre.split(' ')[0]); // «Alumnas › Sofía» (spec 4)
    await migas.getByRole('link', { name: 'Alumnas' }).click();
    await expect(ficha(page)).toHaveCount(0);
    await expect(page).not.toHaveURL(/alumna=/);
  });

  test('computadora: buscar en la lista con la ficha abierta no la vuelve forma ni cierra la sección abierta', async ({ page }, info) => {
    soloPc(info);
    const { completa } = datosAlumnas().ficha;
    await page.setViewportSize({ width: 1280, height: 800 });
    await visit(page, enAlumnas({ alumna: completa.id }));
    await seccion(page, 'Sus datos').click();
    await expect(seccion(page, 'Sus datos')).toHaveAttribute('aria-expanded', 'true');
    // La forma de carga va con `abriendo` (tarea 5: solo al traer otra ficha), no con `yendo` (buscar o filtrar).
    await page.locator('[data-vista="lista"]').getByRole('searchbox', { name: 'Buscar a una alumna' }).fill(completa.nombre.split(' ')[0]);
    await expect(page).toHaveURL(/[?&]q=/);
    await expect(page.locator('[data-vista="lista"] [aria-busy="true"]')).toHaveCount(0); // ya llegó la lista nueva (tarea 6)
    await expect(ficha(page)).not.toHaveAttribute('aria-busy', 'true');
    await expect(seccion(page, 'Sus datos')).toHaveAttribute('aria-expanded', 'true'); // si se hubiera vuelto forma, nacería cerrada
  });

  test('computadora: cerrada y sin nota cabe en 1280 × 800 con el nombre debajo de la foto; con menos de 790 de alto, a su lado; nada se corta ni se encima', async ({ page }, info) => {
    soloPc(info);
    const { completa } = datosAlumnas().ficha;
    const { vencenPronto } = datosAlumnas().lista.ids;
    const cab = ficha(page).locator('[data-ficha="cabecera"]');
    const fotoYNombre = async () => [(await cab.locator('[data-ficha="foto"]').boundingBox())!, (await cab.getByRole('heading').boundingBox())!];
    /**
     * Las piezas de la ficha (cabecera, paquete, acciones, secciones y, con la tarea 8, la nota) una debajo de otra, sin
     * encimarse ni salirse de la columna; y la última se alcanza bajando la columna (con la nota, la ficha baja unos px a
     * 1280 × 800: lo aceptó el usuario el 2026-12-12).
     */
    const sinCortesNiEncimas = async () => {
      expect(await columna(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      const cajas = await ficha(page).locator(':scope > div > *').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).filter((r) => r.height > 0).map((r) => [r.top, r.bottom]));
      for (let i = 1; i < cajas.length; i++) expect(cajas[i][0]).toBeGreaterThanOrEqual(cajas[i - 1][1] - 0.5);
      const alto = page.viewportSize()!.height;
      await columna(page).locator('[data-columna="ficha"]').evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
      await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight }));
      const ultima = await ficha(page).locator(':scope > div > *').last().boundingBox();
      expect(ultima!.y + ultima!.height).toBeLessThanOrEqual(alto + 1);
    };
    await page.setViewportSize({ width: 1280, height: 800 });
    // Sofía, con «Después sigue…» (dos renglones), y Daniela, con seña y dos renglones de círculos: sin nota, caben enteras.
    for (const id of [completa.id, vencenPronto]) {
      await visit(page, enAlumnas({ alumna: id }));
      const [f1, n1] = await fotoYNombre();
      expect(n1.y).toBeGreaterThan(f1.y + f1.height - 1); // a 800: el nombre debajo de la foto, como el dibujo
      const datos = await ficha(page).locator('[data-seccion="datos"]').boundingBox();
      expect(datos!.y + datos!.height).toBeLessThanOrEqual(800);
      await sinCortesNiEncimas();
    }
    await page.setViewportSize({ width: 1280, height: 760 });
    await visit(page, enAlumnas({ alumna: completa.id }));
    const [f2, n2] = await fotoYNombre();
    expect(n2.x).toBeGreaterThan(f2.x + f2.width - 1); // a 760: a su lado
    await sinCortesNiEncimas();
  });

  test('computadora: a 1024 con el menú abierto, la lista angosta y la ficha al lado; sin lugar para dos (letra «Más grande»), la ficha sola con sus medidas de siempre', async ({ page }, info) => {
    soloPc(info);
    const { completa } = datosAlumnas().ficha;
    const lista = page.locator('[data-vista="lista"]');
    const foto = async () => (await ficha(page).locator('[data-ficha="foto"]').boundingBox())!.width;
    await page.setViewportSize({ width: 1280, height: 800 });
    await visit(page, enAlumnas({ alumna: completa.id }));
    await expect(lista).toBeVisible();
    expect(await foto()).toBeCloseTo(52, 0); // la columna (`.pc .d-de2`, p2-linea.css:284)
    // A 1024 con el menú abierto (712 de contenido) la columna cabe (corte de 43rem en computadora; decidido el 2026-12-11):
    // la lista a la izquierda con nombre y seña (sin «Le quedan»), la ficha a la derecha, sin taparla ni cortarse.
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(lista).toBeVisible();
    await expect.poll(foto).toBeCloseTo(52, 0);
    const [l, c] = [(await lista.boundingBox())!, (await columna(page).boundingBox())!];
    expect(l.x + l.width).toBeLessThanOrEqual(c.x + 1);
    expect(c.x + c.width).toBeLessThanOrEqual(1024 + 1);
    expect(await columna(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await expect(lista.getByText('Le quedan', { exact: true })).toBeHidden();
    // Con «Más grande» (43rem pasa de 712): no caben las dos, la ficha toma el lugar de la lista con sus medidas de siempre.
    await page.evaluate(() => document.documentElement.setAttribute('data-letra', 'mas-grande'));
    await expect(lista).toBeHidden();
    await expect.poll(foto).toBeGreaterThan(64); // la de siempre (p1-linea.css:142, 4rem), con la letra más grande
  });

  test('computadora: la ficha más alta que la ventana baja por su cuenta, sin llegar al final de la lista', async ({ page }, info) => {
    soloPc(info);
    // Lo arregla la tarea 5 en su `aside` (la columna fija); aquí solo se prueba que se llega al final de la ficha.
    const { completa } = datosAlumnas().ficha;
    await page.setViewportSize({ width: 1280, height: 800 });
    await visit(page, enAlumnas({ alumna: completa.id })); // «Todas»: la lista es mucho más alta que la ventana
    await seccion(page, 'Sus clases').click();
    await ficha(page).getByRole('button', { name: 'Ver las 5' }).click();
    // La lista, bajada hasta la mitad; la ficha se queda fija junto a ella (la `aside` de la tarea 5, `sticky`).
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight / 2));
    const caja = (await ficha(page).boundingBox())!;
    await page.mouse.move(caja.x + caja.width / 2, 400);
    for (let i = 0; i < 4; i++) await page.mouse.wheel(0, 200);
    // Lo último de esta tarea (la nota de la 8 va debajo y se alcanza igual).
    await expect(ficha(page).locator('[data-seccion="datos"]')).toBeInViewport();
    // Y no fue porque la página llegara al final de la lista (ahí la columna fija se suelta y se vería de todos modos).
    expect(await page.evaluate(() => window.scrollY + window.innerHeight < document.documentElement.scrollHeight - 100)).toBe(true);
  });

  test('celular: se abre encima de la lista y la ✕ la cierra', async ({ page }, info) => {
    soloCel(info);
    const { completa } = datosAlumnas().ficha;
    await visit(page, enAlumnas({}));
    await page.locator('[data-vista="lista"]').getByText(completa.nombre).first().click();
    await expect(ficha(page).getByRole('heading', { name: completa.nombre })).toBeVisible();
    await page.getByRole('banner').getByRole('button', { name: /^(Cerrar|Regresar)/ }).click();
    await expect(ficha(page)).toHaveCount(0);
    await expect(page.locator('[data-vista="lista"]')).toBeVisible();
  });
});

test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });

  test('sin «Ajustar»; vende y devuelve', async ({ page }) => {
    const { completa } = datosAlumnas().ficha;
    await visit(page, enAlumnas({ alumna: completa.id }));
    await expect(ficha(page).getByRole('button', { name: 'Vender paquete', exact: true })).toBeVisible();
    await expect(ficha(page).getByRole('button', { name: 'Reservarle', exact: true })).toBeVisible();
    await expect(ficha(page).getByRole('button', { name: 'Ajustar', exact: true })).toHaveCount(0);
    await expect(ficha(page).getByRole('button', { name: 'Clase perdida. Devolvérsela' })).toHaveCount(2);
  });

  test('con el paquete vencido también ofrece «Devolver» (la hoja de la 10 le pide que se lo pida a Gerencia)', async ({ page }) => {
    const d = datosAlumnas().devolverVencido;
    await visit(page, enAlumnas({ alumna: d.studentId }));
    await expect(ficha(page).getByRole('button', { name: 'Clase perdida. Devolvérsela' })).toHaveCount(1);
    await seccion(page, 'Sus clases').click();
    await expect(ficha(page).locator(`[data-booking="${d.bookingId}"]`).getByRole('button', { name: 'Devolver', exact: true })).toBeVisible();
  });
});

test.describe('La coach', () => {
  test.use({ storageState: COACH_CLASES });

  test('no ve fichas de alumnas', async ({ page }) => {
    const { completa } = datosAlumnas().ficha;
    await visit(page, enAlumnas({ alumna: completa.id }));
    await expect(ficha(page)).toHaveCount(0);
    await expect(page.getByText(completa.nombre)).toHaveCount(0);
  });
});

import { expect, test, type Locator, type Page } from '@playwright/test';
import { DUENA, datosAlumnas, enAlumnas, enClases, reload, revisarAccesibilidad, visit } from './helpers';

// Las entradas de Alumnas dentro de Clases (plan de Alumnas, tarea 15), con `datosAlumnas().entradas`. Lo que guarda va solo
// en `computadora` y sin el reintento de la CI; la clase de hoy da cuatro lugares (la nueva, Lilia, Mayra y Wendy, que le gana
// el suyo a Lilia). Ninguna prueba depende de los textos e íconos que el usuario aún no decide de «Llegó sin reserva» y de
// vender y reservar (el ícono del primer paso, «Le avisamos…», con qué paquete abre): el paquete se elige siempre a mano.
test.use({ storageState: DUENA });

const lista = (page: Page) => page.locator('[data-vista="clase"]');
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pila = (nombre: string) => nombre.split(' ')[0];
/** «Yazmín D.», como `nombreCorto` de Clases (el nombre y la inicial del primer apellido). */
const corto = (nombre: string) => {
  const [n, apellido] = nombre.split(' ');
  return `${n} ${apellido.charAt(0)}.`;
};
const enLaLista = (page: Page, nombre: string) => lista(page).getByRole('button', { name: new RegExp(`^${esc(corto(nombre))}`) });
// El radio va `sr-only` y su círculo lo tapa: se toca su `label` (como A8 y la 13).
const libre = (hoja: Locator) => hoja.locator('label:has(input[type="radio"]:not([disabled]))').first();
// El paquete, elegido a mano: con cuál abre la hoja es una decisión abierta del usuario.
const doce = (hoja: Locator) => hoja.getByRole('radio', { name: /^12 clases/ });
// Las formas son botones con `aria-pressed` en el grupo «Cómo paga» (tarea 3); los paquetes y los lugares, radios.
const forma = (hoja: Locator, nombre: string) => hoja.getByRole('group', { name: 'Cómo paga' }).getByRole('button', { name: new RegExp(`^${nombre}`) });
const monto = (hoja: Locator, como: string) => hoja.getByRole('textbox', { name: `Cuánto paga ${como}` });
/** El número del lugar elegido, de su nombre accesible («Lugar 3, para Lilia», A3). */
const elegido = async (hoja: Locator) => Number((await hoja.getByRole('radio', { checked: true }).getAttribute('aria-label'))?.match(/^Lugar (\d+)/)?.[1]);
/** Su renglón en la lista de la clase (B8): ahí dice «Llegó» si la marcaron. */
const renglon = (page: Page, nombre: string) => lista(page).getByRole('listitem').filter({ hasText: corto(nombre) });

/**
 * La bitácora, en «Lo último» del Inicio (5.8, solo en computadora; antes «Lo último que pasó»): «Recibió sin reserva a» solo
 * lo escribe el servidor con `llegada: true` (y entonces no le avisa a la alumna); «Reservó a», la reserva de siempre, con
 * aviso (`llegada.ts:74`). «Lo último» enseña los cuatro más recientes: lo que se acaba de guardar va arriba.
 */
async function enLaBitacora(page: Page, nombre: string, como: 'llego' | 'reservo') {
  await visit(page, '/panel');
  const actividad = page.getByRole('region', { name: 'Lo último', exact: true });
  const llego = actividad.getByText(new RegExp(`recibió sin reserva a ${esc(nombre)}`, 'i'));
  const reservo = actividad.getByText(new RegExp(`reservó a ${esc(nombre)}`, 'i'));
  await expect((como === 'llego' ? llego : reservo).first()).toBeVisible();
  await expect(como === 'llego' ? reservo : llego).toHaveCount(0);
}

/** La alumna en la lista de su clase: en computadora se abre ahí mismo (B8); en celular, en su hoja (A7). */
async function abrirAlumna(page: Page, nombre: string, pc: boolean) {
  await enLaLista(page, nombre).click();
  if (pc) return lista(page);
  const hoja = page.getByRole('dialog');
  await expect(hoja).toBeVisible();
  return hoja;
}

/** «Reservar por una alumna» de una clase: en la de hoy sin terminar abre «Llegó sin reserva» (B5); en otra, reservar (B9). */
async function reservarEn(page: Page, c: { dia: string; id: string }) {
  await visit(page, enClases({ dia: c.dia, clase: c.id }));
  await lista(page).getByRole('button', { name: 'Reservar por una alumna' }).click();
  await expect(page.getByRole('dialog', { name: 'Reservar por una alumna' })).toBeVisible();
  return page.getByRole('dialog'); // su título cambia en cada paso (`CambiaEncabezado`)
}

async function elegirA(hoja: Locator, nombre: string) {
  await hoja.getByRole('searchbox', { name: '¿Para quién?' }).fill(nombre);
  await hoja.getByRole('button', { name: new RegExp(esc(nombre)) }).first().click();
}

async function escribirNueva(hoja: Locator, d: { nombre: string; apellido: string; celular: string; clave: string }) {
  await hoja.getByLabel('Nombre').fill(d.nombre);
  await hoja.getByLabel('Apellido').fill(d.apellido);
  await hoja.getByLabel('Celular').fill(d.celular);
  await hoja.getByLabel('Correo').fill(`entradas-${d.clave}-${Date.now()}@prueba.mx`);
}

test.describe('la alumna desde su clase', () => {
  test('«Su ficha» lleva a su ficha; al cerrarla, en celular regresa a la clase y en computadora «Alumnas» lleva a la lista (D-56)', async ({ page }, info) => {
    const pc = info.project.name === 'computadora';
    const y = datosAlumnas().entradas.deUnaClase;
    await visit(page, enClases({ dia: y.clase.dia, clase: y.clase.id }));
    const ella = await abrirAlumna(page, y.nombre, pc);
    await expect(ella.getByRole('button', { name: 'Cambiarla' })).toBeVisible();
    await revisarAccesibilidad(page);
    // Una liga del panel (no `visit`): la clase queda en la pila de la 3d, así que hay pantalla anterior.
    await ella.getByRole('link', { name: 'Su ficha' }).click();
    await expect(page).toHaveURL(new RegExp(`/panel/alumnas\\?alumna=${y.id}$`));
    await expect(page.locator('[data-vista="ficha"]')).toContainText(y.nombre);
    // `alCerrarLaFicha('fuera', { computadora, hayAnterior: true })` (tarea 5): la prueba que la 5 no puede hacer, porque
    // `visit` empieza la pila de cero.
    if (pc) {
      // En computadora no hay ✕: «Alumnas» de «dónde estás» es una miga y deja la lista.
      await page.getByRole('navigation', { name: 'Dónde estás' }).getByRole('link', { name: 'Alumnas', exact: true }).click();
      await expect(page).toHaveURL(/\/panel\/alumnas$/);
      await expect(page.locator('[data-vista="lista"]')).toBeVisible();
    } else {
      // En celular, la ✕ regresa como Atrás a la clase de donde vino.
      await page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' }).click();
      await expect(page).toHaveURL(new RegExp(`/panel/clases\\?dia=${y.clase.dia}&clase=${y.clase.id}$`));
      await expect(enLaLista(page, y.nombre)).toBeVisible();
    }
    await expect(page.locator('[data-vista="ficha"]')).toHaveCount(0);
  });

  test('«Cambiarla» va dentro de su hoja y «No, dejarla donde está» regresa a ella', async ({ page }, info) => {
    const pc = info.project.name === 'computadora';
    const y = datosAlumnas().entradas.deUnaClase;
    await visit(page, enClases({ dia: y.clase.dia, clase: y.clase.id }));
    const ella = await abrirAlumna(page, y.nombre, pc);
    // En celular es contenido (A6): la misma hoja cambia, no baja ni sube otra (A9, cambio 20).
    const nodo = pc ? null : await page.getByRole('dialog').elementHandle();
    await ella.getByRole('button', { name: 'Cambiarla' }).click();
    await expect(page.getByRole('dialog', { name: `Cambiar a ${pila(y.nombre)} de clase` })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    if (nodo) expect(await nodo.evaluate((n) => n.isConnected)).toBe(true);
    await page.getByRole('dialog').getByRole('button', { name: 'No, dejarla donde está' }).click();
    if (pc) {
      // En computadora se cierra el cuadro y ella sigue abierta en la lista (B8: `volver` = cerrar el cuadro).
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(lista(page).getByRole('button', { name: 'Cambiarla' })).toBeVisible();
    } else {
      await expect(page.getByRole('dialog').getByRole('link', { name: 'Su ficha' })).toBeVisible();
    }
    await expect(page.getByText(/^Listo\./)).toHaveCount(0);
  });

  test('a menos de 6 horas no sale «Cambiarla»; «Su ficha» y «Cancelar reserva», sí', async ({ page }, info) => {
    // Cambio aceptado 26: A7 y B8 la ofrecen solo con `datos.puede.cancelar === 'a_tiempo'`, como la ficha (spec 7).
    const irma = datosAlumnas().entradas.porEmpezar; // su clase empieza en unas 3 horas
    await visit(page, enClases({ dia: irma.clase.dia, clase: irma.clase.id }));
    const ella = await abrirAlumna(page, irma.nombre, info.project.name === 'computadora');
    await expect(ella.getByText(/^Le quedan \d+ de \d+ clases$/)).toBeVisible(); // sus datos ya llegaron: no se cuenta sobre la forma
    await expect(ella.getByRole('link', { name: 'Su ficha' })).toBeVisible();
    await expect(ella.getByRole('button', { name: 'Cancelar reserva' })).toBeVisible();
    await expect(ella.getByRole('button', { name: 'Cambiarla' })).toHaveCount(0);
  });
});

test.describe('«Cambiarla» desde la clase', () => {
  test.describe.configure({ retries: 0 }); // gasta estado: un reintento la encontraría ya cambiada
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.'));

  test('«Cambiarla» y «Deshacer»: pasa a la otra hora y regresa a su clase', async ({ page }) => {
    const y = datosAlumnas().entradas.deUnaClase;
    await visit(page, enClases({ dia: y.clase.dia, clase: y.clase.id }));
    await (await abrirAlumna(page, y.nombre, true)).getByRole('button', { name: 'Cambiarla' }).click();
    const hoja = page.getByRole('dialog');
    // La lista llega con `diaAction`; la primera llamada en `next dev` tarda más que los 5 s de `expect` (como la 12).
    const otra = hoja.getByRole('button', { name: new RegExp(esc(y.otraHora)) }).first();
    await expect(otra).toBeVisible({ timeout: 15_000 });
    await otra.click();
    await expect(page.getByRole('dialog', { name: '¿En qué lugar?' })).toBeVisible();
    await libre(hoja).click();
    await hoja.getByRole('button', { name: /^Pasarla al lugar \d$/ }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText(new RegExp(`^Listo\\. ${pila(y.nombre)} pasó a las? ${esc(y.otraHora)}, lugar \\d\\.$`))).toBeVisible();
    // El aviso con «Deshacer» dura 7 s: con el foco en su botón se pausa (como la 12). Después dice a dónde volvió (I del
    // dibujo de lo apartado de Alumnas, 2026-12-12).
    const deshacer = page.getByRole('button', { name: 'Deshacer' });
    await deshacer.focus();
    await deshacer.click();
    await expect(page.getByText(new RegExp(`^Listo\\. ${pila(y.nombre)} volvió a las? \\d{1,2}:\\d{2} [AP]M, lugar \\d\\.$`))).toBeVisible();
    await reload(page);
    await expect(enLaLista(page, y.nombre)).toBeVisible();
  });
});

test.describe('«Reservar por una alumna» en una clase de hoy: «Llegó sin reserva» (B5)', () => {
  test.describe.configure({ retries: 0 }); // gasta estado: lugares, ventas y altas no se repiten
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.'));

  test('una nueva que paga con dos formas: la alta, la venta y su lugar se guardan juntos', async ({ page }) => {
    const { llego } = datosAlumnas().entradas;
    const hoja = await reservarEn(page, llego);
    await hoja.getByRole('searchbox', { name: '¿Para quién?' }).fill('Zzyzx Nadie');
    await hoja.getByRole('button', { name: /Es una alumna nueva/ }).click();
    await expect(page.getByRole('dialog', { name: '¿Quién es?' })).toBeVisible();
    await expect(hoja.getByLabel('Paso 1 de 4')).toBeVisible();
    await escribirNueva(hoja, { nombre: 'Marisol', apellido: 'Aké', celular: '998 111 4520', clave: 'marisol' });
    await hoja.getByRole('button', { name: 'Seguir: su paquete' }).click();
    await expect(page.getByRole('dialog', { name: '¿Con qué entra?' })).toBeVisible();
    await doce(hoja).click();
    await hoja.getByRole('button', { name: 'Seguir: su lugar' }).click();
    await libre(hoja).click();
    await hoja.getByRole('button', { name: 'Seguir: cómo paga' }).click();
    await forma(hoja, 'Efectivo').click();
    // Para repartir, antes «Diferentes formas de pago» (crítica 1, 2026-12-15).
    await hoja.getByRole('button', { name: 'Diferentes formas de pago' }).click();
    await forma(hoja, 'Tarjeta').click();
    await monto(hoja, 'en efectivo').pressSequentially('1000');
    await expect(hoja.getByRole('status')).toHaveText(/^Cuadra: los montos suman \$[\d,]+\.$/);
    await hoja.getByRole('button', { name: /^Ya pagó \$[\d,]+: reservar$/ }).click();
    await expect(page.getByText(/^Listo\. Marisol quedó en el lugar \d de las? /)).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // Lo que quedó guardado: la venta con sus dos formas, en su ficha (por «Su ficha» de la clase).
    await reload(page);
    await (await abrirAlumna(page, 'Marisol Aké', true)).getByRole('link', { name: 'Su ficha' }).click();
    const historial = page.locator('[data-vista="ficha"] section[data-seccion="historial"]');
    await historial.getByRole('button', { name: /^Lo que ha pasado/ }).click();
    const venta = historial.getByRole('listitem').filter({ hasText: / le vendió / });
    await expect(venta).toContainText(/\$[\d,]+: \$1,000 en efectivo y \$[\d,]+ con tarjeta/);
  });

  test('una sin clases a la que otra le gana el lugar entre los pasos: no se guarda nada hasta que elige otro', async ({ page }) => {
    const { llego, sinClases: lilia, ganaLugar: wendy } = datosAlumnas().entradas;
    const hoja = await reservarEn(page, llego);
    await elegirA(hoja, lilia.nombre);
    await expect(page.getByRole('dialog', { name: '¿Con qué entra?' })).toBeVisible(); // salta sus datos
    await expect(hoja.getByLabel('Paso 1 de 3')).toBeVisible();
    await doce(hoja).click();
    await hoja.getByRole('button', { name: 'Seguir: su lugar' }).click();
    await libre(hoja).click();
    const n = await elegido(hoja);
    await hoja.getByRole('button', { name: 'Seguir: cómo paga' }).click();
    await forma(hoja, 'Efectivo').click();

    // Entre los pasos, en otra pestaña, Wendy (tiene clases: solo el lugar) toma ese mismo lugar.
    const otra = await page.context().newPage();
    const deWendy = await reservarEn(otra, llego);
    await elegirA(deWendy, wendy.nombre);
    await deWendy.locator('label', { has: otra.getByRole('radio', { name: `Lugar ${n}, libre` }) }).click();
    await deWendy.getByRole('button', { name: `Reservar en el lugar ${n}` }).click();
    await expect(otra.getByText(new RegExp(`^Listo\\. ${pila(wendy.nombre)} quedó en el lugar ${n} de `))).toBeVisible();

    // Lilia: todo o nada. Regresa al lugar con el error, la figura al día y lo de pagar como estaba.
    await hoja.getByRole('button', { name: /^Ya pagó \$[\d,]+: reservar$/ }).click();
    await expect(hoja.getByText(`Alguien acaba de tomar el lugar ${n}. Elige otro.`)).toBeVisible();
    await expect(hoja.getByRole('radio', { name: `Lugar ${n}, de ${pila(wendy.nombre)}` })).toBeDisabled();
    await visit(otra, enAlumnas({ alumna: lilia.id }));
    await expect(otra.locator('[data-vista="ficha"]').getByText('Sin clases', { exact: true })).toBeVisible(); // no se le vendió nada
    await libre(hoja).click();
    await hoja.getByRole('button', { name: 'Seguir: cómo paga' }).click();
    await expect(forma(hoja, 'Efectivo')).toHaveAttribute('aria-pressed', 'true');
    await hoja.getByRole('button', { name: /^Ya pagó \$[\d,]+: reservar$/ }).click(); // el mismo `ventaId`
    await expect(page.getByText(new RegExp(`^Listo\\. ${pila(lilia.nombre)} quedó en el lugar \\d de `))).toBeVisible();
    await reload(otra);
    await expect(otra.locator('[data-vista="ficha"]').getByText('Sin clases', { exact: true })).toHaveCount(0);
    await otra.close();
  });

  test('una que tiene clases, en la ya empezada: solo el lugar, sin cobrar, sin aviso y sin marcar «Llegó»', async ({ page }) => {
    const { llego, conClases: mayra } = datosAlumnas().entradas;
    const hoja = await reservarEn(page, llego);
    await elegirA(hoja, mayra.nombre);
    await expect(hoja.getByRole('button', { name: 'Elige un lugar' })).toBeDisabled();
    await expect(hoja.getByLabel(/^Paso \d de \d$/)).toHaveCount(0);
    await libre(hoja).click();
    await hoja.getByRole('button', { name: /^Reservar en el lugar \d$/ }).click();
    await expect(page.getByText(new RegExp(`^Listo\\. ${pila(mayra.nombre)} quedó en el lugar \\d de `))).toBeVisible();
    // Sin recargar: `recibirAlumnaAction` vuelve a leer el panel (B5 no le pasa `alTerminar`).
    await expect(enLaLista(page, mayra.nombre)).toBeVisible();
    // La sienta, no la marca (spec 7): su renglón no dice «Llegó».
    await expect(renglon(page, mayra.nombre)).not.toContainText('Llegó');
    // La clase ya empezó: `llegada: true` (si no, el servidor diría «Esta clase ya empezó.»), sin aviso a la alumna.
    await enLaBitacora(page, mayra.nombre, 'llego');
  });

  test('una que tiene clases, en una de hoy que aún no empieza: la reserva de siempre, con aviso', async ({ page }) => {
    const { porEmpezar: irma } = datosAlumnas().entradas;
    test.skip(irma.clase.dia !== datosAlumnas().hoy, 'Su clase ya cae mañana (después de las 9 PM): ahí abre el reservar de siempre, no «Llegó sin reserva». Regla 8 de la tarea 5; con test:e2e:hora se elige la hora.');
    // Su clase va llena (regla 2 de la tarea 5): se le cancela («Se le descuenta», B8) y se le vuelve a reservar; queda llena otra vez.
    await visit(page, enClases({ dia: irma.clase.dia, clase: irma.clase.id }));
    await (await abrirAlumna(page, irma.nombre, true)).getByRole('button', { name: 'Cancelar reserva' }).click();
    const cancelar = page.getByRole('dialog', { name: `¿Cancelar la reserva de ${pila(irma.nombre)}?` });
    await expect(cancelar.getByRole('radio', { name: /^Se le descuenta/ })).toBeChecked(); // faltan menos de 6 horas
    await cancelar.getByRole('button', { name: 'Sí, cancelar su reserva' }).click();
    await expect(page.getByText(`Listo. Se canceló la reserva de ${pila(irma.nombre)} y la clase se le descontó.`)).toBeVisible();
    // De hoy y sin terminar: B5 abre «Llegó sin reserva»; la reserva sigue abierta, así que la 13 manda `llegada: false`.
    const hoja = await reservarEn(page, irma.clase);
    await elegirA(hoja, irma.nombre);
    await libre(hoja).click();
    await hoja.getByRole('button', { name: /^Reservar en el lugar \d$/ }).click();
    await expect(page.getByText(new RegExp(`^Listo\\. ${pila(irma.nombre)} quedó en el lugar \\d de `))).toBeVisible();
    await expect(renglon(page, irma.nombre)).not.toContainText('Llegó');
    // «Reservó a» y no «Recibió sin reserva a»: el servidor le avisó (respuesta 1 del 2026-12-09).
    await enLaBitacora(page, irma.nombre, 'reservo');
  });
});

test.describe('reservar por una alumna en una clase que no es de hoy', () => {
  test.describe.configure({ retries: 0 }); // gasta estado: la venta y el alta no se repiten
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.'));

  test('sin clases: «Vender un paquete» y se guardan las dos cosas hasta el «Listo»', async ({ page }) => {
    const v = datosAlumnas().entradas.venderYReservar;
    const hoja = await reservarEn(page, v.clase);
    await elegirA(hoja, v.nombre);
    await libre(hoja).click();
    await hoja.getByRole('button', { name: /^Reservar en el lugar \d$/ }).click(); // el servidor dice que no le quedan
    await expect(hoja.getByRole('heading', { name: 'Sin clases para este día' })).toBeVisible();
    await hoja.getByRole('button', { name: 'Vender un paquete', exact: true }).click();
    await expect(hoja.getByLabel('Paso 1 de 3')).toBeVisible();
    await doce(hoja).click();
    await hoja.getByRole('button', { name: 'Seguir: su lugar' }).click();
    await hoja.getByRole('button', { name: 'Seguir: cómo paga' }).click(); // el lugar que ya eligió se queda
    await forma(hoja, 'Efectivo').click();
    await hoja.getByRole('button', { name: /^Ya pagó \$[\d,]+: vender y reservar$/ }).click();
    await expect(page.getByText(new RegExp(`^Listo\\. ${pila(v.nombre)} tiene un paquete de \\d+ clases y quedó en el lugar \\d de las ${esc(v.clase.etiqueta)}\\.$`))).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(enLaLista(page, v.nombre)).toBeVisible();
  });

  test('«Es una alumna nueva»: la da de alta con su paquete y reservar sigue con ella', async ({ page }) => {
    const v = datosAlumnas().entradas.venderYReservar; // su clase tiene dos libres: Brenda y ella
    const hoja = await reservarEn(page, v.clase);
    await hoja.getByRole('searchbox', { name: '¿Para quién?' }).fill('Zzyzx Nadie');
    await hoja.getByRole('button', { name: /Es una alumna nueva/ }).click();
    await expect(page.getByRole('dialog', { name: '¿Quién es?' })).toBeVisible();
    await escribirNueva(hoja, { nombre: 'Noemí', apellido: 'Kuk', celular: '998 111 6630', clave: 'noemi' });
    await hoja.getByRole('button', { name: 'Seguir: su paquete' }).click();
    await expect(page.getByRole('dialog', { name: '¿Con qué empieza Noemí?' })).toBeVisible();
    await doce(hoja).click();
    await hoja.getByRole('button', { name: 'Seguir: cómo paga' }).click();
    await forma(hoja, 'Efectivo').click();
    await hoja.getByRole('button', { name: /^Ya pagó \$[\d,]+: darla de alta$/ }).click();
    // Sin «Listo» propio: reservar sigue con ella elegida (A8), en el lugar.
    await libre(hoja).click();
    await hoja.getByRole('button', { name: /^Reservar en el lugar \d$/ }).click();
    await expect(page.getByText(new RegExp(`^Listo\\. Noemí quedó en el lugar \\d de las ${esc(v.clase.etiqueta)}\\.$`))).toBeVisible();
  });
});

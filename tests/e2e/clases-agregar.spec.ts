import { expect, test, type BrowserContext, type Page, type Request } from '@playwright/test';
import { puedeSerLaTuya } from '../../src/lib/panel/clases/agregar';
import { CLASES_E2E, DUENA, datosClases, enClases, revisarAccesibilidad, visit } from './helpers';

// «Agregar una clase» (plan de Hoy y Clases, B7). Solo Gerencia (`clases.abrir`); que Recepción y la coach no vean la
// entrada lo prueba el día (B3). Lo que guarda va solo en computadora y se deja como estaba («Deshacer»).
test.use({ storageState: DUENA });

const hoja = (page: Page) => page.getByRole('dialog', { name: 'Agregar una clase' });

async function abrirDesdeElDia(page: Page, dia: string) {
  await visit(page, enClases({ dia }));
  await page.locator('[data-vista="dia"]').getByRole('button', { name: 'Agregar una clase' }).first().click();
  await expect(hoja(page)).toBeVisible();
  // Ya llegó el cuadro: la forma de cargando (role=status) se fue.
  await expect(hoja(page).getByRole('status')).toHaveCount(0);
  return hoja(page);
}

/** Solo la acción que agrega: es la única que manda a la coach (leer el cuadro también es un POST). */
const esAgregar = (r: Request) => r.method() === 'POST' && r.headers()['next-action'] !== undefined && (r.postData() ?? '').includes('"coachId"');

/**
 * Otra persona (la misma cuenta en otra pestaña) agrega a la hora de siempre, con la coach del turno (Andrea, sin cuenta: no
 * le llega ningún aviso). El foco se queda en «Deshacer» de esa pestaña: así el aviso no tiene límite (`pauseUndoToasts`) y
 * `deshacer` la quita aunque lo de en medio tarde. Va en un `finally`.
 */
async function agregarEnOtra(context: BrowserContext, dia: string) {
  const otra = await context.newPage();
  const h = await abrirDesdeElDia(otra, dia);
  await h.getByRole('button', { name: 'Agregar la clase con Andrea' }).click();
  const boton = otra.getByRole('button', { name: 'Deshacer' });
  await boton.focus();
  await expect(boton).toBeFocused();
  return async function deshacer() {
    await boton.click();
    await expect(otra.getByText('Listo, quedó como estaba.')).toBeVisible();
    await otra.close();
  };
}

test('abre con la hora de siempre libre y la coach del turno; el texto justo en cada ancho', async ({ page }, info) => {
  const d = datosClases();
  const h = await abrirDesdeElDia(page, d.agregar.dia);
  await expect(h.getByRole('radio', { name: `${d.agregar.etiqueta}, de siempre` })).toBeChecked();
  await expect(h.getByRole('radio', { name: 'Andrea, da la tarde' })).toBeChecked();
  await expect(h.locator('[data-boleto]')).toContainText(d.agregar.etiqueta);
  await expect(h.getByText('Es solo esta vez; el horario fijo va en Ajustes.')).toBeVisible();
  if (info.project.name === 'computadora') {
    await expect(h.getByText('Una clase extra, a la hora que elijas')).toBeVisible();
    await expect(h.getByRole('button', { name: 'Agregar la clase con Andrea' })).toBeEnabled();
  } else {
    await expect(h.getByText('Una clase extra, a la hora que elijas')).toBeHidden();
    await expect(h.getByRole('button', { name: 'Agregar clase', exact: true })).toBeEnabled();
    await expect(h.getByRole('heading', { name: 'Quién la da · Andrea' })).toBeVisible();
  }
  await revisarAccesibilidad(page);
  await h.getByRole('button', { name: 'Mejor no' }).click();
  await expect(h).toBeHidden();
});

test('con «Otra hora» abierta la hoja no cabe: los botones se quedan a la vista y no tapan lo que se enfoca', async ({ page }, info) => {
  const tamanos = info.project.name === 'computadora' ? [[1024, 768], [1280, 800], [1440, 900]] : [[390, 844]];
  for (const [width, height] of tamanos) {
    await page.setViewportSize({ width, height });
    const h = await abrirDesdeElDia(page, datosClases().agregar.dia);
    const botones = [h.getByRole('button', { name: /^Agregar (la )?clase/ }), h.getByRole('button', { name: 'Mejor no' })];
    for (const b of botones) await expect(b).toBeInViewport({ ratio: 1 });
    await h.getByRole('button', { name: 'Otra hora' }).click();
    for (const b of botones) await expect(b).toBeInViewport({ ratio: 1 });
    // La coach elegida, al llegar con Tab, queda entera arriba de los botones.
    const coach = h.getByRole('radiogroup', { name: 'Quién la da' }).getByRole('radio', { checked: true });
    await h.getByRole('radiogroup', { name: 'Las demás horas' }).getByRole('radio').and(h.locator('[tabindex="0"]')).focus();
    await page.keyboard.press('Tab');
    await expect(coach).toBeFocused();
    await expect
      .poll(async () => {
        const [c, b] = [await coach.boundingBox(), await botones[0].boundingBox()];
        return c!.y + c!.height <= b!.y;
      })
      .toBe(true);
    await h.getByRole('button', { name: 'Mejor no' }).click();
    await expect(h).toBeHidden();
  }
});

test('«Otra hora»: las demás, las tachadas y su renglón; la coach sigue al turno', async ({ page }) => {
  const d = datosClases();
  const h = await abrirDesdeElDia(page, d.agregar.dia);
  await h.getByRole('button', { name: 'Otra hora' }).click();
  await expect(h.getByRole('button', { name: 'Otra hora' })).toHaveAttribute('aria-expanded', 'true');
  await expect(h.getByRole('radio', { name: '8:00 AM, ya hay clase' })).toBeDisabled();
  await expect(h.getByText('Las tachadas ya tienen clase.')).toBeVisible();
  await h.getByRole('radio', { name: '7:00 AM', exact: true }).click();
  await expect(h.getByRole('radio', { name: '7:00 AM', exact: true })).toBeChecked();
  await expect(h.getByRole('radio', { name: /, da la mañana$/ })).toBeChecked();
  await revisarAccesibilidad(page);
  await h.getByRole('button', { name: 'Mejor no' }).click();
});

test('un día sin horas de siempre libres: las demás ya abiertas y «Elige la hora» apagado', async ({ page }) => {
  const h = await abrirDesdeElDia(page, datosClases().sinAbrir.dia);
  await expect(h.getByRole('button', { name: 'Otra hora' })).toHaveCount(0);
  await expect(h.getByText('Las horas del horario normal ya tienen clase. Elige otra.')).toBeVisible();
  await expect(h.getByRole('button', { name: 'Elige la hora' })).toBeDisabled();
  await expect(h.locator('[data-boleto]')).toContainText('Elige la hora');
  await h.getByRole('button', { name: 'Mejor no' }).click();
});

test('sin internet: la hoja lo dice y lo elegido se queda', async ({ page, context }) => {
  const d = datosClases();
  const h = await abrirDesdeElDia(page, d.agregar.dia);
  await h.getByRole('radio', { name: new RegExp(`^${CLASES_E2E.coachNueva}, `) }).click();
  await context.setOffline(true);
  try {
    await h.getByRole('button', { name: /^Agregar (clase|la clase con )/ }).click();
    await expect(h.getByRole('alert')).toHaveText('No se pudo agregar la clase. Revisa tu internet y vuelve a intentar.');
  } finally {
    await context.setOffline(false);
  }
  await expect(h.getByRole('radio', { name: `${d.agregar.etiqueta}, de siempre` })).toBeChecked();
  await expect(h.getByRole('radio', { name: new RegExp(`^${CLASES_E2E.coachNueva}, `) })).toBeChecked();
  await expect(h.getByText('Es solo esta vez; el horario fijo va en Ajustes.')).toHaveCount(0);
  await expect(h.getByRole('button', { name: /^Agregar (clase|la clase con )/ })).toBeEnabled();
  await h.getByRole('button', { name: 'Mejor no' }).click();
});

test('se toca una vez: con dos toques se manda una sola, y mientras guarda nada cambia', async ({ page }) => {
  const d = datosClases();
  const h = await abrirDesdeElDia(page, d.agregar.dia);
  // La acción se queda esperando y al final se corta: nada se guarda.
  let mandadas = 0;
  let cortar = () => {};
  const espera = new Promise<void>((ok) => (cortar = ok));
  await page.route('**/panel/clases**', async (ruta) => {
    if (!esAgregar(ruta.request())) return ruta.fallback();
    mandadas++;
    await espera;
    await ruta.abort('internetdisconnected');
  });
  const andrea = h.getByRole('radio', { name: 'Andrea, da la tarde' });
  // Los dos en el mismo instante, antes de que la pantalla se vuelva a pintar.
  await h.getByRole('button', { name: /^Agregar (clase|la clase con )/ }).evaluate((b: HTMLButtonElement) => {
    b.click();
    b.click();
  });
  await expect(h.getByRole('button', { name: 'Agregando…' })).toHaveAttribute('aria-busy', 'true');
  await expect(h.getByRole('radiogroup', { name: 'Quién la da' })).toHaveAttribute('aria-disabled', 'true');
  await expect(h.getByRole('button', { name: 'Mejor no' })).toHaveCount(0);
  await andrea.focus();
  await page.keyboard.press('ArrowRight');
  await expect(andrea).toBeFocused();
  await expect(andrea).toBeChecked();
  cortar();
  await expect(h.getByRole('alert')).toHaveText('No se pudo agregar la clase. Revisa tu internet y vuelve a intentar.');
  expect(mandadas).toBe(1);
  await h.getByRole('button', { name: 'Mejor no' }).click();
});

test('si la cierran mientras guarda y no sale, lo dice un aviso', async ({ page }) => {
  const d = datosClases();
  const h = await abrirDesdeElDia(page, d.agregar.dia);
  let cortar = () => {};
  const espera = new Promise<void>((ok) => (cortar = ok));
  await page.route('**/panel/clases**', async (ruta) => {
    if (!esAgregar(ruta.request())) return ruta.fallback();
    await espera;
    await ruta.abort('internetdisconnected');
  });
  await h.getByRole('button', { name: /^Agregar (clase|la clase con )/ }).click();
  await expect(h.getByRole('button', { name: 'Agregando…' })).toBeVisible();
  await h.getByRole('button', { name: 'Cerrar' }).click();
  await expect(h).toBeHidden();
  cortar();
  await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'No se pudo agregar la clase. Revisa tu internet y vuelve a intentar.' })).toBeVisible();
});

test('agregarla y deshacerla', async ({ page }, info) => {
  test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.');
  const d = datosClases();
  const h = await abrirDesdeElDia(page, d.agregar.dia);
  await h.getByRole('button', { name: 'Agregar la clase con Andrea' }).click();
  // El foco en «Deshacer» quita el límite del aviso mientras se mira lo demás.
  const deshacer = page.getByRole('button', { name: 'Deshacer' });
  await deshacer.focus();
  try {
    await expect(h).toBeHidden();
    await expect(page.getByText(`Listo. Ya hay clase el ${d.agregar.nombre} a las ${d.agregar.etiqueta} con Andrea.`)).toBeVisible();
  } finally {
    await deshacer.click();
    await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
  }
  const otra = await abrirDesdeElDia(page, d.agregar.dia);
  await expect(otra.getByRole('radio', { name: `${d.agregar.etiqueta}, de siempre` })).toBeChecked();
  await otra.getByRole('button', { name: 'Mejor no' }).click();
});

test('mientras está agregada, su hora sale tachada, también al volver a abrir la hoja sin recargar', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.');
  const d = datosClases();
  // Esta pestaña ya la leyó libre. La hoja nace de nuevo en cada apertura (`key={vez}`) y lee el cuadro otra vez: no debe
  // salir la hora libre y elegida de la vez anterior.
  await (await abrirDesdeElDia(page, d.agregar.dia)).getByRole('button', { name: 'Mejor no' }).click();
  await expect(hoja(page)).toBeHidden();
  const deshacer = await agregarEnOtra(context, d.agregar.dia);
  try {
    await page.locator('[data-vista="dia"]').getByRole('button', { name: 'Agregar una clase' }).first().click();
    const h = hoja(page);
    await expect(h.getByRole('radio', { name: `${d.agregar.etiqueta}, ya hay clase` })).toBeDisabled();
    await expect(h.getByRole('button', { name: 'Elige la hora' })).toBeDisabled();
    await h.getByRole('button', { name: 'Mejor no' }).click();
  } finally {
    await deshacer();
  }
});

test('si alguien la agrega mientras tanto: el error va solo, esa hora queda tachada y la coach no cambia', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.');
  const d = datosClases();
  const h = await abrirDesdeElDia(page, d.agregar.dia);
  const deshacer = await agregarEnOtra(context, d.agregar.dia);
  try {
    await h.getByRole('button', { name: 'Agregar la clase con Andrea' }).click();
    await expect(h.getByRole('alert')).toHaveText(`Alguien acaba de agregar una clase a las ${d.agregar.etiqueta}. Elige otra hora.`);
    await expect(h.getByText('Es solo esta vez; el horario fijo va en Ajustes.')).toHaveCount(0);
    await expect(h.getByRole('radio', { name: `${d.agregar.etiqueta}, ya hay clase` })).toBeDisabled();
    await expect(h.getByRole('button', { name: 'Elige la hora' })).toBeDisabled();
    await expect(h.getByRole('radio', { name: 'Andrea, da la tarde' })).toBeChecked();
    // El día de atrás ya la enseña, sin recargar.
    await h.getByRole('button', { name: 'Mejor no' }).click();
    await expect(page.locator(`[data-vista="dia"] a[aria-label^="${d.agregar.etiqueta}, "]:not([aria-label*="Cancelada"])`)).toBeVisible();
  } finally {
    await deshacer();
  }
});

test('si se fue el internet y el reintento choca en esa hora, dice que puede ser la suya', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.');
  const d = datosClases();
  const h = await abrirDesdeElDia(page, d.agregar.dia);
  // Para la hoja es lo mismo si la primera llegó al servidor o no: solo sabe que no hubo respuesta. Aquí se corta antes, y la
  // otra pestaña pone la clase (con su «Deshacer» para dejar todo como estaba).
  await context.setOffline(true);
  try {
    await h.getByRole('button', { name: 'Agregar la clase con Andrea' }).click();
    await expect(h.getByRole('alert')).toContainText('Revisa tu internet');
  } finally {
    await context.setOffline(false);
  }
  const deshacer = await agregarEnOtra(context, d.agregar.dia);
  try {
    await h.getByRole('button', { name: 'Agregar la clase con Andrea' }).click();
    await expect(h.getByRole('alert')).toHaveText(puedeSerLaTuya(d.agregar.hora));
  } finally {
    await deshacer();
  }
});

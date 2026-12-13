import { expect, test, type Page, type Route } from '@playwright/test';
import { ULTIMAS_KEY } from '../../src/lib/panel/ultimas-alumnas';
import { DUENA, revisarAccesibilidad, visit } from './helpers';

// Las piezas comunes de Hoy y Clases (A9 del plan), en el muestrario. Ninguna prueba cambia la semilla: la alumna de la
// muestra de reservar no existe en la base y nadie aprieta «Reservar en el lugar …».
test.use({ storageState: DUENA });
test.setTimeout(120_000);

const PIEZAS = ['hoja-d33', 'boleto', 'lugares', 'buscar', 'hija', 'alumna', 'reservar', 'entradas', 'su-puesto', 'paquete', 'como-paga', 'llego', 'vender-y-reservar'];

/** Lo que pide una acción de servidor de Next: un POST con su cabecera. */
const esAccion = (r: Route) => r.request().method() === 'POST' && 'next-action' in r.request().headers();

/** Al cerrar la hoja, lo que corre de entrada o de salida ya terminó. */
const quieta = (page: Page) => page.waitForFunction(() => document.querySelector('[role=dialog]')?.getAnimations({ subtree: true }).every((a) => a.playState !== 'running'));

test('el índice y cada pieza pasan la revisión de accesibilidad', async ({ page }) => {
  await visit(page, '/panel/muestrario');
  await expect(page.getByRole('heading', { name: 'Muestrario de las piezas' })).toBeVisible();
  await revisarAccesibilidad(page);
  for (const p of PIEZAS) {
    await visit(page, `/panel/muestrario/${p}`);
    await revisarAccesibilidad(page);
  }
});

test('la hoja D-33: con error, el error va solo', async ({ page }) => {
  await visit(page, '/panel/muestrario/hoja-d33?abierta=hoja');
  const hoja = page.getByRole('dialog', { name: '¿Cancelar la clase de las 10:00 AM?' });
  await expect(hoja.getByText('Les llega en su app y por correo.')).toBeVisible();
  await revisarAccesibilidad(page);
  await visit(page, '/panel/muestrario/hoja-d33?abierta=hoja-error');
  await expect(hoja.getByRole('alert')).toHaveText(/No se pudo cancelar/);
  await expect(hoja.getByText('Les llega en su app y por correo.')).toHaveCount(0);
  await expect(hoja.getByRole('button', { name: 'Ver a quiénes' })).toHaveCount(0);
  await expect(hoja.getByRole('button', { name: 'Sí, cancelar la clase' })).toBeVisible();
});

test.describe('buscar una alumna', () => {
  const RUTA = '/panel/muestrario/buscar';

  test.beforeEach(async ({ page }) => {
    // Cada visita empieza sin «Vinieron hace poco»: lo que se eligió en otra prueba no sale en ésta.
    await page.addInitScript((clave) => localStorage.removeItem(clave), ULTIMAS_KEY);
  });

  test('vacío, elegir y luego sale en «Vinieron hace poco»', async ({ page }) => {
    await visit(page, `${RUTA}?abierta=1`);
    const hoja = page.getByRole('dialog', { name: 'Buscar una alumna' });
    const campo = hoja.getByRole('searchbox', { name: '¿Para quién?' });
    await campo.fill('zzzzqq');
    await expect(hoja.getByText('No encontramos a nadie con «zzzzqq».')).toBeVisible();
    await campo.fill('mart');
    const sofia = hoja.getByRole('button', { name: /Sofía Martínez/ }).first();
    await expect(sofia).toBeVisible();
    await sofia.click();
    await expect(hoja).toBeHidden();
    await page.getByRole('button', { name: 'Buscar una alumna' }).click();
    await expect(hoja.getByRole('heading', { name: 'Vinieron hace poco' })).toBeVisible();
    await expect(sofia).toBeVisible();
  });

  test('una respuesta lenta que llega después de cambiar lo buscado no pisa a la nueva', async ({ page }) => {
    await visit(page, `${RUTA}?abierta=1`);
    const hoja = page.getByRole('dialog', { name: 'Buscar una alumna' });
    const campo = hoja.getByRole('searchbox', { name: '¿Para quién?' });
    let soltar = () => {};
    const gate = new Promise<void>((listo) => (soltar = listo));
    let pidio = () => {};
    const primera = new Promise<void>((listo) => (pidio = listo));
    let n = 0;
    await page.route(`**${RUTA}**`, async (r) => {
      if (!esAccion(r) || n++ > 0) return r.continue();
      pidio();
      await gate; // la de «mart» tarda: llega después de que ya se buscó otra cosa
      return r.continue();
    });
    try {
      await campo.fill('mart');
      await primera;
      await campo.fill('zzzzqq');
      // Next atiende una acción a la vez: se da tiempo a que la nueva se pida antes de soltar la vieja.
      await page.waitForTimeout(500);
      soltar();
      await expect(hoja.getByText('No encontramos a nadie con «zzzzqq».')).toBeVisible();
      await expect(hoja.getByRole('button', { name: /Sofía Martínez/ })).toHaveCount(0);
      await page.waitForTimeout(400);
      await expect(hoja.getByText('No encontramos a nadie con «zzzzqq».')).toBeVisible();
      await expect(hoja.getByRole('button', { name: /Sofía Martínez/ })).toHaveCount(0);
    } finally {
      soltar();
      await page.unroute(`**${RUTA}**`);
    }
  });

  test('sin red sale el texto del internet con «Intentar de nuevo», que funciona al volver la red', async ({ page }) => {
    await visit(page, `${RUTA}?abierta=1`);
    const hoja = page.getByRole('dialog', { name: 'Buscar una alumna' });
    const campo = hoja.getByRole('searchbox', { name: '¿Para quién?' });
    await page.route(`**${RUTA}**`, (r) => (esAccion(r) ? r.abort('internetdisconnected') : r.continue()));
    try {
      await campo.fill('mart');
      await expect(hoja.getByRole('alert')).toContainText('No pudimos conectar. Revisa tu internet e intenta de nuevo.');
      await expect(hoja.getByRole('button', { name: /Sofía Martínez/ })).toHaveCount(0);
    } finally {
      await page.unroute(`**${RUTA}**`);
    }
    await hoja.getByRole('button', { name: 'Intentar de nuevo' }).click();
    await expect(hoja.getByRole('button', { name: /Sofía Martínez/ }).first()).toBeVisible();
    await expect(hoja.getByRole('alert')).toHaveCount(0);
  });
});

test('la figura grande: radios, el aviso a la alumna y las flechas', async ({ page }) => {
  await visit(page, '/panel/muestrario/reservar?abierta=lugar');
  const hoja = page.getByRole('dialog', { name: 'Reservar por una alumna' });
  await expect(hoja.getByRole('button', { name: 'Elige un lugar' })).toBeDisabled();
  await hoja.getByRole('radio', { name: /, libre$/ }).first().check();
  await expect(hoja.getByRole('radio', { name: /, para Ivonne$/ })).toBeChecked();
  await expect(hoja.getByRole('button', { name: /^Reservar en el lugar \d+$/ })).toBeEnabled();
  await expect(hoja.getByText('Le avisamos a Ivonne en su app y por correo.')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(hoja.getByRole('radio', { checked: true })).toHaveAccessibleName(/, para Ivonne$/);
  await revisarAccesibilidad(page);
});

test('reservar en una clase llena', async ({ page }) => {
  await visit(page, '/panel/muestrario/reservar?abierta=llena');
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Esta clase ya está llena' })).toBeVisible();
});

test('la alumna desde la clase: su paquete, llamar, «Cambiarla» y «Su ficha»', async ({ page }) => {
  await visit(page, '/panel/muestrario/alumna?abierta=1');
  const hoja = page.getByRole('dialog');
  await expect(hoja.getByText(/^(Vence|Venció) el /)).toBeVisible();
  await expect(hoja.getByRole('link', { name: /^Llamarle a / })).toHaveAttribute('href', /^tel:/);
  // Alumnas 15: el registro ya trae «Su ficha» y «Cambiarla». «Cambiarla» sale porque `claseDeMuestra` (A1) elige una clase
  // a tiempo (cambio aceptado 26); a menos de 6 horas no sale (lo mira clases-alumnas.spec.ts).
  await expect(hoja.getByRole('link', { name: 'Su ficha' })).toHaveAttribute('href', /^\/panel\/alumnas\?alumna=/);
  await expect(hoja.getByRole('button', { name: 'Cambiarla' })).toBeVisible();
});

test.describe('con las entradas de Alumnas de prueba', () => {
  const RUTA = '/panel/muestrario/entradas';

  test('«Cambiarla» cambia el contenido sin bajar ni volver a subir la hoja, y «Regresar» vuelve', async ({ page }) => {
    await visit(page, RUTA);
    await page.getByRole('button', { name: 'La alumna, con entradas de prueba' }).click();
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('button', { name: 'Cambiarla' })).toBeVisible();
    await quieta(page);
    const nodo = await hoja.elementHandle();
    await hoja.getByRole('button', { name: 'Cambiarla' }).click();
    await expect(hoja.getByRole('heading', { name: 'Cambiarla (prueba)' })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    expect(await nodo!.evaluate((n) => n.isConnected)).toBe(true); // el mismo diálogo, no uno nuevo
    // Ninguna animación de la hoja corre (no bajó ni volvió a subir).
    expect(await nodo!.evaluate((n) => n.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0);
    await hoja.getByRole('button', { name: 'Regresar' }).click();
    await expect(hoja.getByRole('button', { name: 'Cambiarla' })).toBeVisible();
    await expect(hoja.getByRole('heading', { name: 'Cambiarla (prueba)' })).toHaveCount(0);
  });

  test('la alumna al cerrar y volver a abrir empieza en el primer paso, y «Lugar N» se ve desde que abre', async ({ page }) => {
    await visit(page, RUTA);
    const abrir = page.getByRole('button', { name: 'La alumna, con entradas de prueba' });
    const hoja = page.getByRole('dialog');
    await abrir.click();
    await hoja.getByRole('button', { name: 'Cambiarla' }).click();
    await expect(hoja.getByRole('heading', { name: 'Cambiarla (prueba)' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(hoja).toBeHidden();
    // La lectura tarda: mientras llega, su lugar ya está (viene en la clase) y no hay paso de Cambiarla.
    let soltar = () => {};
    const gate = new Promise<void>((listo) => (soltar = listo));
    await page.route(`**${RUTA}**`, async (r) => {
      if (!esAccion(r)) return r.continue();
      await gate;
      return r.continue();
    });
    try {
      await abrir.click();
      await expect(hoja.getByText(/^Lugar \d+$/)).toBeVisible();
      await expect(hoja.getByRole('heading', { name: 'Cambiarla (prueba)' })).toHaveCount(0);
    } finally {
      soltar();
    }
    await expect(hoja.getByRole('button', { name: 'Cambiarla' })).toBeVisible();
    await expect(hoja.getByText(/^Lugar \d+$/)).toBeVisible();
    // La ruta se quita cuando la petición retenida ya salió: quitarla antes la daría por atendida.
    await page.unrouteAll({ behavior: 'wait' });
  });

  test('una entrada de hoja propia se abre una sola vez, sin parpadear', async ({ page }) => {
    await visit(page, RUTA);
    await page.getByRole('button', { name: 'Llegó sin reserva (prueba)' }).click();
    const hoja = page.getByRole('dialog', { name: 'Llegó sin reserva (prueba)' });
    await expect(hoja).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await quieta(page);
    await page.waitForTimeout(600); // si se cerrara y volviera a abrir, aquí correría otra vez
    expect(await hoja.evaluate((n) => n.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length)).toBe(0);
  });
});

test('la hija abierta: en computadora, el primer paso de «dónde estás» la cierra', async ({ page }, info) => {
  test.skip(info.project.name !== 'computadora', 'Solo computadora');
  await visit(page, '/panel/muestrario/hija?abierta=1');
  const migas = page.getByRole('navigation', { name: 'Dónde estás' });
  await expect(migas).toContainText('Pieza abierta');
  await migas.getByRole('link', { name: 'Muestrario' }).click();
  await expect(page.getByText('La hija está abierta.')).toHaveCount(0);
  await expect(page).toHaveURL(/\/panel\/muestrario\/hija/);
});

test('la hija abierta con cambios sin guardar: el primer paso pregunta una sola vez y, al confirmar, la cierra', async ({ page }, info) => {
  test.skip(info.project.name !== 'computadora', 'Solo computadora');
  await visit(page, '/panel/muestrario/hija?abierta=1');
  await page.getByRole('checkbox', { name: 'Hay cambios sin guardar' }).check();
  const migas = page.getByRole('navigation', { name: 'Dónde estás' });
  await migas.getByRole('link', { name: 'Muestrario' }).click();
  const pregunta = page.getByRole('alertdialog', { name: '¿Salir sin guardar?' });
  await expect(pregunta).toBeVisible();
  await expect(page.getByRole('alertdialog')).toHaveCount(1);
  await expect(page.getByText('La hija está abierta.')).toBeVisible();
  await pregunta.getByRole('button', { name: 'Salir sin guardar' }).click();
  await expect(pregunta).toBeHidden();
  await expect(page.getByText('La hija está abierta.')).toHaveCount(0);
  await expect(page).toHaveURL(/\/panel\/muestrario\/hija/);
});

test('la hija abierta: en celular, la ✕ la cierra sin salir de la pantalla', async ({ page }, info) => {
  test.skip(info.project.name !== 'telefono', 'Solo teléfono');
  // El muestrario no es del menú: la ✕ sale con o sin hija. Que en una pantalla del menú salga solo con hija lo prueba A5 (Vitest).
  await visit(page, '/panel/muestrario/hija?abierta=1');
  await expect(page.getByText('La hija está abierta.')).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' }).click();
  await expect(page.getByText('La hija está abierta.')).toHaveCount(0);
  await expect(page).toHaveURL(/\/panel\/muestrario\/hija/);
});

// Alumnas 16: el índice lleva a las piezas de Alumnas. «El precio que cambia» (tarea 4) no lleva liga: es solo de pruebas.
test('el índice lleva a las piezas de Alumnas', async ({ page }) => {
  await visit(page, '/panel/muestrario');
  for (const [pieza, nombre] of [['paquete', 'Elegir el paquete'], ['como-paga', '¿Cómo paga?'], ['llego', 'Llegó sin reserva'], ['vender-y-reservar', 'Vender y reservar']] as const) {
    await expect(page.getByRole('link', { name: nombre, exact: true })).toHaveAttribute('href', `/panel/muestrario/${pieza}`);
  }
  await expect(page.getByRole('link', { name: 'El precio que cambia' })).toHaveCount(0);
});

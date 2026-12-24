import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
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

// El aviso «Listo» en tableta (600 a 1023; dibujo del 2026-12-24, 1798121430-3a78): mide lo que su texto, al centro, a 20 de
// arriba, sin llegar al logo ni a la ✕ o la campana. A 600 exactos sonner todavía aplica su regla de celular (globals.css).
test('el aviso «Listo» mide lo que su texto en tableta, al centro, sin tocar el logo ni la ✕; celular y computadora, igual', async ({ page }, info) => {
  test.skip(info.project.name !== 'computadora', 'Pone sus propios anchos');
  await page.emulateMedia({ reducedMotion: 'reduce' }); // sin la bajada: se mide ya en su lugar
  const LARGO = 'Listo. Acomodaste la foto de «Galería, la grande». Sale en tu página cuando publiques.';
  const aviso = page.locator('[data-sonner-toast]');
  const caja = async (l: Locator) => (await l.boundingBox())!;
  const equis = page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' });

  /** Saca el aviso (con `largo`, con el texto más largo del panel) y devuelve su caja, ya revisado que nada se corta. */
  const sacar = async (boton: string, largo = false) => {
    await visit(page, '/panel/muestrario/hoja-d33');
    if (letra) await page.evaluate((v) => { document.documentElement.dataset.letra = v; }, letra);
    await page.getByRole('button', { name: boton, exact: true }).click();
    await expect(aviso).toHaveAttribute('data-mounted', 'true');
    if (largo) await aviso.locator('[data-title]').evaluate((e, x) => { e.textContent = x; }, LARGO);
    expect(await aviso.evaluate((e) => e.scrollWidth <= e.clientWidth), 'nada se sale del aviso').toBe(true);
    return caja(aviso);
  };
  let letra = '';

  const CASOS = [['Avisar «Listo»', false], ['«Listo» con «Deshacer»', false], ['«Listo» con «Deshacer»', true]] as const;
  for (const [ancho, conLetra] of [[600, ''], [601, ''], [768, ''], [1023, ''], [600, 'mas-grande'], [1023, 'mas-grande']] as const) {
    letra = conLetra;
    await page.setViewportSize({ width: ancho, height: 960 });
    for (const [boton, largo] of CASOS) {
      const donde = `a ${ancho}${letra && `, ${letra}`}, ${boton}${largo ? ', texto largo' : ''}`;
      const a = await sacar(boton, largo);
      expect(Math.abs(a.x + a.width / 2 - ancho / 2), `${donde}: al centro`).toBeLessThanOrEqual(1);
      expect(a.y, `${donde}: arriba`).toBeCloseTo(letra ? 25 : 20, 0);
      expect(a.width, `${donde}: tope`).toBeLessThanOrEqual(Math.min(letra ? 750 : 600, ancho - 240) + 0.5);
      // Con «Más grande» la orilla de la cabecera crece de 24 a 30 y el tope no: quedan 9.4 al logo (15.4 con la letra normal). En Linux el logo se pinta unos 5 px más ancho (10.1).
      const logo = await caja(page.getByRole('banner').getByText('LÜMA', { exact: true }));
      expect(a.x - (logo.x + logo.width), `${donde}: al logo`).toBeGreaterThan(letra ? 0 : 8);
      expect((await caja(equis)).x - (a.x + a.width), `${donde}: a la ✕`).toBeGreaterThanOrEqual(15);
      // Con lugar de sobra, mide lo que su texto y no el tope.
      if (ancho === 1023 && !largo && !letra) expect(a.width, `${donde}: lo que su texto`).toBeLessThan(500);
    }
  }
  letra = '';

  // Celular: de orilla a orilla, 14 arriba y 16 a los lados. Computadora: lo que su texto, al centro, 20 arriba.
  for (const ancho of [390, 599]) {
    await page.setViewportSize({ width: ancho, height: 844 });
    for (const [boton, largo] of CASOS) expect(await sacar(boton, largo), `a ${ancho}, ${boton}`).toMatchObject({ x: 16, y: 14, width: ancho - 32 });
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const [boton, largo] of CASOS) {
    const a = await sacar(boton, largo);
    expect(Math.abs(a.x + a.width / 2 - 640), `a 1280, ${boton}: al centro`).toBeLessThanOrEqual(1);
    expect(a.y).toBeCloseTo(20, 0);
    if (largo) expect(a.width).toBeCloseTo(600, 0);
    else expect(a.width).toBeLessThan(500);
  }

  // La campana (pantallas del menú) va en el mismo lugar que la ✕: lo medido contra una vale para la otra.
  await page.setViewportSize({ width: 600, height: 960 });
  await visit(page, '/panel/muestrario/hoja-d33');
  const x = await caja(equis);
  await visit(page, '/panel/ajustes');
  const campana = await caja(page.getByRole('banner').getByRole('link', { name: /avisos/i }));
  expect(campana).toMatchObject({ x: x.x, width: x.width });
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

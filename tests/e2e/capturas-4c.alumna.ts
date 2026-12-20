import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { ALUMNA, CODIGO, OFERTA_CEL, OFERTA_COMPU, OFERTA_SIN, PANEL_URL, abrirUnaClase, correoDe, cuentaNueva, entrarComo, escribirCodigo, esComputadora, llenarDatos, marcarTerminos, pedirCodigo, terminarConocete, visit } from './alumna-helpers';
import { avisoQuieto, fotoFija } from './capturas-comun';

// Las fotos que le faltaban a la red para la 4c (la app de las alumnas, D-60 a D-63): las pantallas que el dibujo de la 3e
// pone a 360, 768, 1024 y 1440 px, más la 404 del panel. Los otros archivos de capturas toman 390 y 1280; éste suma los
// anchos que no tenían, con lo que la app enseña hoy, y la casilla de Términos de «¿Cómo te llamas?» (D-62) en sus tres
// estados a 390, 768 y 1280. Solo con CAPTURAS=1; quedan en fidelidad/alumna/
// (no va a git), como `4c-<nombre>-<ancho>.png`.
//
// Se corre sola, con su propia base recién preparada:
// CAPTURAS=1 E2E_PORT=3101 pnpm exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora capturas-4c
// Cada captura sale con fotoFija (capturas-comun.ts), como la red de la base compartida (pnpm red alumna): sin animaciones
// y sin reloj. Las horas, las fechas, «hace N min», las cuentas regresivas y el saludo se escriben fijos en la imagen.
// Este archivo no está en `scripts/red-filas.cjs`: corre en el grupo «resto» de la red (en la CI, como un trabajo más).
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
// El servidor de desarrollo compila cada pantalla la primera vez que se abre.
test.setTimeout(240_000);
test.use({ deviceScaleFactor: 1 });

const solo = (info: TestInfo, proyecto: 'alumna-telefono' | 'alumna-computadora') => test.skip(info.project.name !== proyecto, proyecto === 'alumna-telefono' ? 'Es del teléfono' : 'Es de computadora');

/** Pone la ventana al ancho de la foto (y su alto, el de un aparato de ese ancho). */
async function ancho(page: Page, width: number) {
  const alto = { 360: 740, 768: 1024, 1024: 768, 1440: 900 }[width] ?? 900;
  await page.setViewportSize({ width, height: alto });
}

async function foto(page: Page, nombre: string) {
  // El cursor a una orilla: si se queda sobre un botón, sale con su color de «al pasar el cursor».
  await page.mouse.move(0, 0);
  // A que terminen las entradas (la hoja que sube, la ventana, la línea de Tu camino).
  await page.waitForTimeout(1500);
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished.catch(() => undefined))));
  const width = page.viewportSize()!.width;
  const lado = esComputadora(page) ? 'computadora' : 'celular';
  // Con una hoja o ventana encima se toma la pantalla; sin ella, la página entera (en computadora el armazón es del alto de la ventana).
  const entera = !(await page.getByRole('dialog').count()) && !esComputadora(page);
  await fotoFija(page, `fidelidad/alumna/${lado}/4c-${nombre}-${width}.png`, { fullPage: entera });
}

/** Las reservas de la que es tarde (su próxima) y de la última a tiempo, de las ligas de Mis clases (celular y tableta). */
async function reservas(page: Page) {
  await visit(page, '/mis-clases');
  const ligas = page.getByRole('main').getByRole('link', { name: /^(Toca para cambiarla o cancelarla|.+ · \d+:\d\d [AP]M)/ });
  const id = async (l: ReturnType<Page['getByRole']>) => {
    const u = new URL((await l.getAttribute('href'))!, 'http://x').searchParams;
    return (u.get('cancelar') ?? u.get('clase'))!;
  };
  return { tarde: await id(ligas.first()), aTiempo: await id(ligas.last()) };
}

/** Esa ventana de «Cambiar tu clase»: la de una reserva de Mis clases. */
async function abrirTuClase(page: Page) {
  await page.getByRole('main').getByRole('link', { name: /^(Toca para cambiarla o cancelarla|.+ · \d+:\d\d [AP]M)/ }).last().click();
  await expect(page.getByRole('dialog').getByText('Tu clase.')).toBeVisible();
}

/** «¿Cómo te llamas?» con sus datos y la casilla de Términos en sus tres estados: sin marcar, con su error y marcada. */
async function tusDatosConCasilla(page: Page) {
  const hoja = page.getByRole('dialog');
  await expect(hoja.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
  await hoja.getByLabel('Nombre', { exact: true }).fill('Sofía');
  await hoja.getByLabel('Apellido').fill('Martínez');
  await hoja.getByLabel('Celular', { exact: true }).fill('9981115530');
  await hoja.getByLabel('Día').fill('14');
  await hoja.getByLabel('Mes', { exact: true }).fill('3');
  await hoja.getByLabel('Año').fill('1994');
  await foto(page, 'tus-datos');
  await hoja.getByRole('button', { name: 'Continuar' }).click();
  await expect(hoja.getByRole('alert').filter({ hasText: 'Marca la casilla para crear tu cuenta.' })).toBeVisible();
  await foto(page, 'tus-datos-sin-casilla');
  await marcarTerminos(hoja);
  await foto(page, 'tus-datos-marcada');
  return hoja;
}

test('a 390 y a 1280, la casilla de Términos en «¿Cómo te llamas?»', async ({ page }, info) => {
  await page.setViewportSize(info.project.name === 'alumna-computadora' ? { width: 1280, height: 800 } : { width: 390, height: 844 });
  await cuentaNueva(page, 'c4c-casilla');
  await tusDatosConCasilla(page);
});

// --- 768: la tableta, desde el proyecto del teléfono ---

test.describe('a 768, la primera vez', () => {
  test('Entrar, el código, Tus datos, Conócete, Tu salud y el aviso de «Listo»', async ({ page }, info) => {
    solo(info, 'alumna-telefono');
    await ancho(page, 768);
    await visit(page, '/entrar');
    await foto(page, 'entrar');

    await pedirCodigo(page, correoDe(page, 'c4c768'));
    await page.getByLabel('Tu código de 6 números').fill('4829');
    await foto(page, 'codigo');
    await escribirCodigo(page, '000000');
    await expect(page.getByRole('alert').filter({ hasText: 'Mmm, ese código no coincide.' })).toBeVisible();
    // La app deja el cuadro con foco y los números seleccionados (code-step.tsx); se espera a que el foco llegue.
    await expect(page.locator('#codigo')).toBeFocused();
    await foto(page, 'codigo-equivocado');

    await escribirCodigo(page);
    const hoja = await tusDatosConCasilla(page);
    // La lista de países, desplegada bajo el campo con su buscador arriba (4c, grupo 4); se cierra con Esc.
    await hoja.getByRole('button', { name: /^País: México, \+52/ }).click();
    await expect(page.getByRole('combobox', { name: 'Busca tu país' })).toBeVisible();
    await foto(page, 'paises');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('combobox', { name: 'Busca tu país' })).toHaveCount(0);
    await hoja.getByRole('button', { name: 'Continuar' }).click();
    await expect(hoja.getByRole('heading', { name: 'Cuéntale a tu coach cómo llegas.' })).toBeVisible();
    await foto(page, 'conocete');
    await terminarConocete(hoja);

    // Tu salud, con lo que dejó el alta («No», «No» y su permiso; en tableta es su página, no una ventana). Ya no hay
    // alumnas nuevas que nunca la llenaron: lo de salud no se salta.
    await visit(page, '/cuenta/datos');
    await page.getByRole('link', { name: 'Actualizar tu salud', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Tu salud' })).toBeVisible();
    await foto(page, 'tu-salud');

    // El aviso de «Listo»: cambia el celular.
    await visit(page, '/cuenta/datos');
    await page.getByRole('button', { name: 'Cambiar celular' }).click();
    await page.getByRole('dialog', { name: 'Tu celular' }).getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Listo: cambiamos tu celular.')).toBeVisible();
    await avisoQuieto(page);
    await foto(page, 'aviso-listo');
  });
});

test.describe('a 768, con Sofía', () => {
  test.use({ storageState: ALUMNA });

  test('el horario, Elegir lugar, Paquetes, Ver movimientos, Mis datos, el correo, Qué te avisamos', async ({ page }, info) => {
    solo(info, 'alumna-telefono');
    await ancho(page, 768);
    await visit(page, '/');
    await foto(page, 'horario-dia');
    await page.getByRole('button', { name: 'Ver la semana' }).filter({ visible: true }).click();
    await foto(page, 'horario-semana');
    await page.getByRole('button', { name: 'Ver el día' }).filter({ visible: true }).click();
    await abrirUnaClase(page);
    await foto(page, 'elegir-lugar');

    await visit(page, '/paquetes');
    await foto(page, 'paquetes');
    await page.getByRole('link', { name: 'Ver movimientos' }).filter({ visible: true }).first().click();
    await expect(page.getByRole('dialog', { name: /movimientos/ })).toBeVisible();
    await foto(page, 'movimientos');

    await visit(page, '/cuenta/datos');
    await foto(page, 'mis-datos');
    // El correo: el primer paso y el segundo (no se confirma: Sofía se queda igual).
    await page.getByRole('button', { name: 'Cambiar correo' }).click();
    const hoja = page.getByRole('dialog');
    await foto(page, 'correo-1');
    await hoja.getByLabel('Tu correo nuevo').fill(correoDe(page, 'c4c-correo'));
    await hoja.getByRole('button', { name: 'Enviarme un código' }).click();
    const codigo = page.getByRole('dialog', { name: 'Escribe tu código.' });
    await expect(codigo).toBeVisible();
    await foto(page, 'correo-2');
    await codigo.getByLabel('Tu código de 6 números').fill(String(CODIGO) === '111111' ? '222222' : '111111');
    await expect(codigo.getByRole('alert').filter({ hasText: 'Mmm, ese código no coincide.' })).toBeVisible();
    await expect(page.locator('#codigo')).toBeFocused();
    await foto(page, 'correo-2-mal');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await visit(page, '/cuenta/avisos');
    await expect(page.getByRole('switch', { name: 'Correo' })).toBeVisible();
    await foto(page, 'que-te-avisamos');
  });
});

test.describe('a 768, Mis clases', () => {
  test('Mis clases, la hoja de tu clase, Cancelar y «Listo», «¿Quitamos la pausa?» y la meta lograda', async ({ browser }, info) => {
    solo(info, 'alumna-telefono');
    const tableta = { width: 768, height: 1024 };
    const page = await entrarComo(browser, info, 'misclases-cel@prueba.mx', tableta);
    await visit(page, '/mis-clases');
    await foto(page, 'mis-clases');
    await abrirTuClase(page);
    await foto(page, 'tu-clase');

    // Cancelar: la ventana de la clase de a tiempo, y al final cancela de verdad (el aviso de «Listo» de Mis clases).
    const { aTiempo } = await reservas(page);
    await visit(page, `/mis-clases?cancelar=${aTiempo}`);
    await expect(page.getByRole('dialog').getByRole('heading')).toBeVisible();
    await foto(page, 'cancelar');
    await page.getByRole('dialog').getByRole('button', { name: 'Sí, cancelar' }).click();
    await avisoQuieto(page);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await foto(page, 'cancelar-hecho');
    await page.close();

    const enPausa = await entrarComo(browser, info, 'cap2d-enpausa@prueba.mx', tableta);
    await visit(enPausa, '/mis-clases');
    await foto(enPausa, 'mis-clases-en-pausa');
    await visit(enPausa, '/mis-clases?quitar=pausa');
    await expect(enPausa.getByRole('dialog')).toBeVisible();
    await foto(enPausa, 'quitar-pausa');
    await enPausa.close();

    const meta = await entrarComo(browser, info, 'cap2d-meta-primera@prueba.mx', tableta);
    await visit(meta, '/mis-clases');
    await expect(meta.getByRole('dialog')).toBeVisible();
    await foto(meta, 'meta-lograda');
    await meta.close();
  });

  test('Reserva hecha', async ({ browser }, info) => {
    solo(info, 'alumna-telefono');
    // Su propia alumna sin reservas: con `primera-cel` (la de reservar y las capturas del 2c) dependía de quién reservó antes.
    const page = await entrarComo(browser, info, 'cap4c-primera@prueba.mx', { width: 768, height: 1024 });
    await page.addInitScript(() => Object.defineProperty(Notification, 'permission', { get: () => 'default' }));
    await visit(page, '/');
    await abrirUnaClase(page);
    await page.getByRole('dialog').getByRole('button', { name: /^Reservar el lugar \d+$/ }).click();
    await expect(page).toHaveURL(/\/hecha$/, { timeout: 60_000 });
    // Como en el 2c: sube sola «¿Te recordamos tu clase?» y luego «Pon LÜMA en tu inicio»; la foto va al final, ya sin hojas.
    await expect(page.getByRole('dialog', { name: '¿Te recordamos tu clase?' })).toBeVisible();
    await page.getByRole('dialog', { name: '¿Te recordamos tu clase?' }).getByRole('button', { name: 'Cerrar' }).click();
    await page.getByRole('button', { name: 'Entendido' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await foto(page, 'reserva-hecha');
    await page.close();
  });

  test('Tus avisos', async ({ browser }, info) => {
    solo(info, 'alumna-telefono');
    // Su propia alumna: abrir la página deja vistos sus dos avisos nuevos.
    const page = await entrarComo(browser, info, 'cap2e-pagina-cel@prueba.mx', { width: 768, height: 1024 });
    await visit(page, '/avisos');
    await expect(page.getByRole('main').getByRole('region', { name: 'Nuevos' })).toBeVisible();
    await foto(page, 'tus-avisos');
    await page.close();
  });
});

// --- 360: el celular chico ---

test('a 360, Conócete y Tu salud con la pregunta de lesiones', async ({ page }, info) => {
  solo(info, 'alumna-telefono');
  await ancho(page, 360);
  const hoja = await cuentaNueva(page, 'c4c360');
  await llenarDatos(hoja);
  await foto(page, 'conocete');
  await hoja.getByRole('group', { name: '¿Tienes alguna lesión o molestia?' }).getByRole('button', { name: 'Sí' }).click();
  await expect(hoja.getByLabel('Cuéntanos cuál')).toBeVisible();
  await foto(page, 'conocete-lesion');
  // Termina con «No» y «No» (lo de salud no se salta): así Tu salud abre con «No» y «Sí» enseña el campo.
  await terminarConocete(hoja);

  await visit(page, '/cuenta/datos');
  await page.getByRole('link', { name: 'Actualizar tu salud', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Tu salud' })).toBeVisible();
  await foto(page, 'tu-salud');
  await page.locator('main').getByRole('group', { name: '¿Tienes alguna lesión o molestia?' }).getByRole('button', { name: 'Sí' }).click();
  await expect(page.locator('main').getByLabel('Cuéntanos cuál')).toBeVisible();
  await foto(page, 'tu-salud-lesion');
});

// --- La 404 del panel. La de la alumna, a 390 y a 1280, la saca capturas-paginas.alumna.ts (`2f-no-existe`) ---

test('la página que no existe, la del panel', async ({ page }, info) => {
  if (info.project.name === 'alumna-computadora') await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${PANEL_URL}/esta-pagina-no-existe`);
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('link', { name: 'Ir al inicio' })).toBeVisible();
  await foto(page, 'panel-404');
});

// --- 1024 y 1440: la computadora con el menú angosto y a todo ancho ---

test.describe('a 1024, con Sofía', () => {
  test.use({ storageState: ALUMNA });

  test('el horario del día y de la semana, y Mis clases', async ({ page }, info) => {
    solo(info, 'alumna-computadora');
    await ancho(page, 1024);
    await visit(page, '/');
    await foto(page, 'horario-dia');
    await page.getByRole('button', { name: 'Ver la semana' }).filter({ visible: true }).click();
    await foto(page, 'horario-semana');
    await page.getByRole('button', { name: 'Ver el día' }).filter({ visible: true }).click();
    await visit(page, '/mis-clases');
    await foto(page, 'mis-clases');
  });

  test('a 1440, el horario de la semana', async ({ page }, info) => {
    solo(info, 'alumna-computadora');
    await ancho(page, 1440);
    await visit(page, '/');
    await page.getByRole('button', { name: 'Ver la semana' }).filter({ visible: true }).click();
    await foto(page, 'horario-semana');
    await page.getByRole('button', { name: 'Ver el día' }).filter({ visible: true }).click();
  });
});

// --- El aviso que flota al llegar al horario con un lugar esperándola (D-63), a los cinco anchos ---

for (const [proyecto, anchos, dos] of [
  ['alumna-telefono', [390, 768], OFERTA_CEL],
  ['alumna-computadora', [1024, 1280, 1440], OFERTA_COMPU],
] as const) {
  for (const [cual, sesion] of [
    ['uno', OFERTA_SIN],
    ['dos', dos],
  ] as const) {
    test.describe(`su lugar liberado flota en el horario: ${cual} (${proyecto})`, () => {
      test.use({ storageState: sesion });
      test('el aviso', async ({ page }, info) => {
        solo(info, proyecto);
        await ancho(page, anchos[0]);
        await visit(page, '/');
        // Primero la ventana de cada lugar; con la ✕, sale el aviso.
        for (let i = 0; i < (cual === 'dos' ? 2 : 1); i++) await page.getByRole('dialog').getByRole('button', { name: 'Cerrar y decidir después' }).click();
        const aviso = page.locator('[data-aviso-oferta]');
        await expect(aviso).toBeVisible();
        // Se queda mientras el cursor está encima: se avisa sin mover el de verdad, para que el botón no salga «al pasar».
        await aviso.dispatchEvent('pointerover');
        for (const w of anchos) {
          await ancho(page, w);
          await foto(page, `horario-flota-${cual}`);
        }
      });
    });
  }
}

test.describe('a 1440, con Sofía', () => {
  test.use({ storageState: ALUMNA });

  test('Mis clases', async ({ page }, info) => {
    solo(info, 'alumna-computadora');
    await ancho(page, 1440);
    await visit(page, '/mis-clases');
    await foto(page, 'mis-clases');
  });
});

// --- Varios paquetes con pausa o revisión (B2 y D-63): el boleto de Paquetes y Mis clases ---

// `cap4c-<caso>` (scripts/e2e-prepare.ts, solo con CAPTURAS). En celular, a 390 (y los de `TODOS` a 360 y 768); en computadora,
// a 1280 (y los de `TODOS` a 1024 y 1440). «tres» es el más largo: la tercera tarjeta queda bajo la pantalla y se recorre.
const TODOS = ['revision', 'aceptada', 'mes'];
for (const [caso, que] of [
  ['revision', 'uno en pausa y otro en revisión'],
  ['dospausas', 'los dos en pausa'],
  ['luego', 'el único que corre, en pausa, y otro que empieza después'],
  ['tres', 'tres: pausa, revisión y pausa'],
  ['ilimitado', 'el Ilimitado en pausa y otro que corre'],
  ['verano', 'un nombre sin número y otro largo'],
  ['aceptada', 'uno con la pausa aceptada que todavía no empieza'],
  ['manana', 'otro que empieza mañana'],
  ['mes', 'otro que empieza a más de dos semanas'],
] as const) {
  test(`varios paquetes: ${que}`, async ({ browser }, info) => {
    const compu = info.project.name === 'alumna-computadora';
    const page = await entrarComo(browser, info, `cap4c-${caso}@prueba.mx`, compu ? { width: 1280, height: 800 } : { width: 390, height: 844 });
    const anchos = !TODOS.includes(caso) ? [compu ? 1280 : 390] : compu ? [1280, 1024, 1440] : [390, 360, 768];
    for (const w of anchos) {
      if (w !== page.viewportSize()!.width) await ancho(page, w);
      await visit(page, '/paquetes');
      await expect(page.getByText(/^en \d paquetes$|^y 1 paquete más$/).filter({ visible: true }).first()).toBeVisible();
      await foto(page, `varios-${caso}-paquetes`);
      await visit(page, '/mis-clases');
      await foto(page, `varios-${caso}-mis-clases`);
    }
    await page.close();
  });
}

test('Mis clases: no se pudo congelar, sin nota del equipo', async ({ browser }, info) => {
  const compu = info.project.name === 'alumna-computadora';
  const page = await entrarComo(browser, info, 'cap4c-sinnota@prueba.mx', compu ? { width: 1280, height: 800 } : { width: 390, height: 844 });
  await visit(page, '/mis-clases');
  await expect(page.getByText('El equipo no pudo aceptar tu solicitud. Tu paquete sigue igual.').filter({ visible: true })).toBeVisible();
  await foto(page, 'mis-clases-nosepudo-sin-nota');
  await page.close();
});

test.describe('a 1024, con su lugar liberado', () => {
  test.use({ storageState: OFERTA_COMPU });

  test('el horario y Mis clases de Olga', async ({ page }, info) => {
    solo(info, 'alumna-computadora');
    await ancho(page, 1024);
    await visit(page, '/');
    await expect(page.getByRole('dialog').getByRole('heading', { name: 'Se liberó tu lugar.' })).toBeVisible();
    // Al abrir la app sale la ventana del lugar liberado; el aviso que flota, al cerrarla (abajo).
    await foto(page, 'horario-liberado');
    await visit(page, '/mis-clases');
    await expect(page.getByRole('heading', { name: /^Se liberó tu lugar/ }).filter({ visible: true }).first()).toBeVisible();
    await foto(page, 'mis-clases-liberado');
  });
});

test('a 1440, Congelar', async ({ browser }, info) => {
  solo(info, 'alumna-computadora');
  const page = await entrarComo(browser, info, 'congela-compu@prueba.mx', { width: 1440, height: 900 });
  await visit(page, '/congelar');
  await expect(page.getByRole('radio', { name: 'Viaje' })).toBeAttached();
  await page.getByRole('radio', { name: 'Viaje' }).check({ force: true });
  await foto(page, 'congelar');
  await page.close();
});

test('a 1440, el aviso de «Listo» de Mis clases', async ({ browser }, info) => {
  solo(info, 'alumna-computadora');
  const page = await entrarComo(browser, info, 'misclases-compu@prueba.mx', { width: 1440, height: 900 });
  await visit(page, '/mis-clases');
  // Cancela la última, a tiempo: el aviso va al centro de la columna de las clases.
  await page.getByRole('link', { name: /^Cancelar tu clase del? / }).last().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Sí, cancelar' }).click();
  await avisoQuieto(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await foto(page, 'cancelar-hecho');
  await page.close();
});

import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { CODIGO, PUERTO, alumnaLista, conTeclado, esComputadora, escribirCodigo, pedirCodigo, ready, visit } from './alumna-helpers';
import { fotoFija } from './capturas-comun';

// Las fotos de la Red del acceso de la alumna (contraseña; plan 2026-12-15, T14): una por estado aprobado que no sale ya en
// otra foto, para compararlas con los dibujos (acceso-p1 `j-*`, página 2 `k-*` y el caso 15). Solo con CAPTURAS=1; quedan en
// fidelidad/alumna/ como `acceso-<estado>-<ancho>.png` (no va a git). Cada una sale con fotoFija (capturas-comun.ts), como la
// red de la base compartida: sin animaciones y sin reloj.
//
// Anchos: 390 y 768 en el proyecto del celular, y 1280 en el de computadora; 768 donde la ventana cambia. Con el teclado,
// 390 × 844 (336) y 360 × 740 (291), como los dibujos.
//
// El Horario que se ve detrás de Entrar y de «Crea tu cuenta» es el de la base de siempre. La escena del dibujo (las clases de
// las 8, 9 y 10 con Mary Tere y la de las 6 PM con Valeria, con sus fotos) la arma scripts/e2e-datos-escena-acceso.ts solo con
// CAPTURAS_ESCENA_ACCESO=1: moverla en la siembra de todos cambiaría las coaches de las fotos de las demás pantallas.
//
// Cuentas: las de siempre de la base (scripts/e2e-prepare.ts: acceso-con, acceso-sin, acceso-cambia, acceso-c15-*, acceso-c15b-*,
// acceso-fondo-cambia-*), que no cambian la base de la red. Ninguna pasa de 2 códigos por corrida (el tope es 5 por correo
// cada 15 minutos y los dos proyectos comparten cuenta): los estados que siguen en la misma hoja se fotografían en ella
// misma, cambiando el ancho de la ventana, no abriéndola otra vez.
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
// El servidor de desarrollo compila cada pantalla la primera vez que se abre.
test.setTimeout(240_000);
test.use({ deviceScaleFactor: 1 });

const CLAVE = 'Reformer2026';
const PRUEBAS = `http://localhost:${PUERTO}/api/pruebas/contrasena`;
const TECLADOS = [
  { ancho: 390, alto: 844, px: 336 },
  { ancho: 360, alto: 740, px: 291 },
] as const;
const ALTOS: Record<number, number> = { 360: 740, 390: 844, 768: 1024, 1280: 800 };

/**
 * Con la escena del dibujo de Tu cuenta (CAPTURAS_ESCENA_ACCESO y CAPTURAS_ESCENA_C15, scripts/e2e-datos-escena-acceso.ts: Sofía Martínez con
 * su paquete, su próxima clase y la contraseña) las fotos de Tu cuenta y del caso 15 usan a esa Sofía; sin ella, las cuentas de siempre.
 */
const ESCENA = !!process.env.CAPTURAS_ESCENA_ACCESO && !!process.env.CAPTURAS_ESCENA_C15;
const SOFIA = { telefono: 'sofia.martinez@gmail.mx', computadora: 'sofia.martinez@gmail.com' } as const;
const proyecto = (info: TestInfo) => info.project.name.replace('alumna-', '');
/** Los anchos de cada proyecto: 390 y 768 en el celular; 1280 en la computadora. */
const cuentaCon = (info: TestInfo) => (ESCENA ? SOFIA[proyecto(info) as keyof typeof SOFIA] : 'acceso-cambia@prueba.mx');
const cuentaC15 = (info: TestInfo) => (ESCENA ? SOFIA[proyecto(info) as keyof typeof SOFIA] : `acceso-c15-${proyecto(info)}@prueba.mx`);
const anchosDe = (info: TestInfo): number[] => (info.project.name === 'alumna-telefono' ? [390, 768] : [1280]);

async function ancho(page: Page, w: number) {
  await page.setViewportSize({ width: w, height: ALTOS[w] });
}

/** Termina todo lo que se mueve, también lo del shadow root de NumberFlow (el «6» del saldo de Tu cuenta). */
async function todoQuieto(page: Page) {
  await page.evaluate(async () => {
    const animaciones = () => {
      const todas: Animation[] = [...document.getAnimations()];
      for (const e of document.querySelectorAll('*')) if (e.shadowRoot) todas.push(...e.shadowRoot.getAnimations());
      return todas.filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity));
    };
    for (let i = 0; i < 5; i++) {
      const pendientes = animaciones();
      if (!pendientes.length) break;
      await Promise.all(pendientes.map((a) => a.finished.catch(() => undefined)));
    }
  });
}

/** La foto: con el ratón fuera (sin «hover»), tras las entradas de las hojas y de NumberFlow, y con el nombre del ancho. */
async function foto(page: Page, nombre: string) {
  await page.mouse.move(0, 0);
  await page.waitForTimeout(1500);
  await todoQuieto(page);
  const w = page.viewportSize()!.width;
  const lado = esComputadora(page) ? 'computadora' : 'celular';
  await fotoFija(page, `fidelidad/alumna/${lado}/acceso-${nombre}-${w}.png`);
}

/** La foto del estado actual en cada ancho del proyecto; la ventana vuelve al primero. */
async function fotosEn(page: Page, info: TestInfo, nombre: string, anchos = anchosDe(info)) {
  for (const w of anchos) {
    await ancho(page, w);
    await foto(page, nombre);
  }
  await ancho(page, anchos[0]);
}

/** El teclado, a 390 y a 360: una foto de cada una, con el estado actual. Al terminar, sin teclado y a 390. */
async function fotosConTeclado(page: Page, nombre: string) {
  for (const { ancho: w, alto, px } of TECLADOS) {
    await page.setViewportSize({ width: w, height: alto });
    await conTeclado(page, 0);
    await conTeclado(page, px);
    await foto(page, `${nombre}-teclado`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await conTeclado(page, 0);
}

async function entraConClave(page: Page, correo: string) {
  await visit(page, '/entrar');
  await page.getByLabel('Tu correo').fill(correo);
  await page.getByLabel('Tu contraseña', { exact: true }).fill(CLAVE);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/entrar'));
  await ready(page);
}

async function pruebas(page: Page, metodo: 'put' | 'delete', correo: string) {
  const r = await page.request[metodo](`${PRUEBAS}?correo=${encodeURIComponent(correo)}`);
  expect(r.ok()).toBe(true);
}

/** En Entrar, a la hoja vacía; con el correo y la contraseña de las fotos. */
async function entrarConDatos(page: Page) {
  await visit(page, '/entrar');
  const hoja = page.getByRole('dialog');
  await hoja.getByLabel('Tu correo').fill('sofia.martinez@gmail.com');
  await hoja.getByLabel('Tu contraseña', { exact: true }).fill(CLAVE);
  return hoja;
}

test.describe('Entrar', () => {
  test('vacío, mal, muchos intentos, la pausa y el código que no sale', async ({ page }, info) => {
    for (const w of anchosDe(info)) {
      await ancho(page, w);

      await visit(page, '/entrar');
      await expect(page.getByRole('dialog').getByRole('heading', { name: 'Qué gusto verte.' })).toBeVisible();
      await foto(page, 'entrar-vacio');

      // Mal: «no coinciden», con la contraseña todavía escrita.
      await page.route('**/sign-in/email', (r) => r.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ code: 'INVALID_EMAIL_OR_PASSWORD', message: 'x' }) }));
      let hoja = await entrarConDatos(page);
      await hoja.getByRole('button', { name: 'Entrar', exact: true }).click();
      await expect(hoja.getByText('Mmm, no coinciden. ¿Revisas tu correo y tu contraseña?')).toBeVisible();
      await foto(page, 'entrar-mal');
      await page.unroute('**/sign-in/email');

      // Muchos intentos: la nota con reloj, «Entrar» y Google apagados.
      await page.route('**/sign-in/email', (r) => r.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ code: 'TOO_MANY_REQUESTS', message: 'x' }) }));
      hoja = await entrarConDatos(page);
      await hoja.getByRole('button', { name: 'Entrar', exact: true }).click();
      await expect(hoja.getByText('Van varios intentos. Espera 15 minutos o entra con un código.')).toBeVisible();
      await foto(page, 'entrar-muchos');
      await page.unroute('**/sign-in/email');

      // La cuenta en pausa, con su texto corto y «Escribir por WhatsApp».
      await page.route('**/email-otp/send-verification-otp', (r) =>
        r.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ code: 'CUENTA_DESACTIVADA', message: 'Cuenta desactivada' }) }),
      );
      await visit(page, '/entrar');
      hoja = page.getByRole('dialog');
      await hoja.getByLabel('Tu correo').fill('sofia.martinez@gmail.com');
      await hoja.getByRole('button', { name: /Entra con un código$/ }).click();
      await expect(hoja.getByText('Tu cuenta está en pausa. Escríbenos y lo vemos.')).toBeVisible();
      await foto(page, 'entrar-pausa');
      await page.unroute('**/email-otp/send-verification-otp');

      // `j-lcod`: el código no sale (sin internet): el error pegado a la liga.
      await page.route('**/email-otp/send-verification-otp', (r) => r.abort('failed'));
      await visit(page, '/entrar');
      hoja = page.getByRole('dialog');
      await hoja.getByLabel('Tu correo').fill('sofia.martinez@gmail.com');
      await hoja.getByRole('button', { name: /Entra con un código$/ }).click();
      await expect(hoja.locator('#liga-falla')).toBeVisible();
      await foto(page, 'entrar-liga-sinred');
      await page.unroute('**/email-otp/send-verification-otp');
    }
  });

  test.describe('sin Google (dentro de Instagram)', () => {
    test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 300.0.0.0' });
    test('Entrar toma todo el renglón', async ({ page }, info) => {
      for (const w of anchosDe(info)) {
        await ancho(page, w);
        await visit(page, '/entrar');
        await page.getByRole('button', { name: 'Prefiero seguir aquí con mi correo' }).click();
        await expect(page.getByRole('dialog').getByRole('heading', { name: 'Qué gusto verte.' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Entrar con Google' })).toHaveCount(0);
        await foto(page, 'entrar-sin-google');
      }
    });
  });
});

test.describe('Crea tu cuenta', () => {
  // El límite del paso 1: 5 revisiones por correo; la sexta dice «Van varios intentos…». Un correo con cuenta para cada ancho
  // (con uno libre, la primera revisión ya pasaría al paso 2).
  const LIMITE: Record<number, string> = {
    390: 'acceso-fondo-cambia-telefono@prueba.mx',
    768: 'acceso-c15b-telefono@prueba.mx',
    1280: 'acceso-c15b-computadora@prueba.mx',
  };

  test('paso 1, «ya tiene cuenta», el límite y paso 2', async ({ page }, info) => {
    for (const w of anchosDe(info)) {
      await ancho(page, w);
      await visit(page, '/entrar');
      let hoja = page.getByRole('dialog');
      await hoja.getByRole('button', { name: /Crea tu cuenta$/ }).click();
      await expect(hoja.getByRole('heading', { name: 'Crea tu cuenta.' })).toBeVisible();
      await foto(page, 'crea-1');

      await hoja.getByLabel('Tu correo').fill('acceso-con@prueba.mx');
      await hoja.getByRole('button', { name: 'Continuar' }).click();
      await expect(hoja.locator('#correo-error')).toContainText('Ese correo ya tiene cuenta.');
      await foto(page, 'crea-ya-tiene');

      await visit(page, '/entrar');
      hoja = page.getByRole('dialog');
      await hoja.getByRole('button', { name: /Crea tu cuenta$/ }).click();
      await hoja.getByLabel('Tu correo').fill(LIMITE[w]);
      for (let i = 0; i < 6; i++) {
        await hoja.getByRole('button', { name: 'Continuar' }).click();
        if (i < 5) await expect(hoja.locator('#correo-error')).toContainText('Ese correo ya tiene cuenta.');
      }
      await expect(hoja.getByText('Van varios intentos. Espera 15 minutos.')).toBeVisible();
      await foto(page, 'crea-limite');

      await visit(page, '/entrar');
      hoja = page.getByRole('dialog');
      await hoja.getByRole('button', { name: /Crea tu cuenta$/ }).click();
      await hoja.getByLabel('Tu correo').fill('sofi.mtz@outlook.com');
      await hoja.getByRole('button', { name: 'Continuar' }).click();
      await expect(hoja.getByRole('heading', { name: 'Crea tu contraseña.' })).toBeVisible();
      await foto(page, 'crea-2');
    }
  });
});

// «Crea tu contraseña» y «Tu contraseña nueva» tras el código: con y sin teclado, y el pase vencido (`j-ven`). Una cuenta sin
// contraseña (acceso-sin) y una con ella (acceso-con): un código cada una.
test.describe('tras el código', () => {
  const CASOS = [
    { quien: 'sin', correo: 'acceso-sin@prueba.mx', titulo: 'Crea tu contraseña.', teclado: true },
    { quien: 'con', correo: 'acceso-con@prueba.mx', titulo: 'Tu contraseña nueva.', teclado: true },
  ] as const;

  for (const { quien, correo, titulo, teclado } of CASOS) {
    test(`«${titulo}»: sin teclado, con teclado y con el pase vencido`, async ({ page }, info) => {
      await pruebas(page, 'put', correo);
      await visit(page, '/entrar');
      await pedirCodigo(page, correo);
      await escribirCodigo(page);
      await page.waitForURL((u) => u.pathname === '/');
      const hoja = page.getByRole('dialog', { name: titulo });
      await expect(hoja).toBeVisible();
      await fotosEn(page, info, `${quien}-hoja`);

      if (teclado && info.project.name === 'alumna-telefono') {
        await hoja.getByLabel('Contraseña nueva', { exact: true }).fill(CLAVE);
        await hoja.getByLabel('Contraseña nueva', { exact: true }).focus();
        await fotosConTeclado(page, `${quien}-hoja`);
        await hoja.getByLabel('Contraseña nueva', { exact: true }).fill('');
      }

      // El pase venció mientras escribía: el aviso bajo el botón, los campos quietos y la ✕ como salida.
      await hoja.getByLabel('Contraseña nueva', { exact: true }).fill(CLAVE);
      await hoja.getByLabel('Escríbela otra vez', { exact: true }).fill(CLAVE);
      await pruebas(page, 'delete', correo);
      await hoja.getByRole('button', { name: 'Guardar contraseña' }).click();
      await expect(hoja.locator('#contrasena-falla')).toBeVisible();
      await fotosEn(page, info, `${quien}-hoja-vencido`);
    });
  }
});

// Tu cuenta › Contraseña con contraseña (acceso-cambia: entra con ella, sin código): el renglón, el código que no sale, el
// código, la hoja y `j-pas` (el pase venció: otro código). 2 códigos por corrida.
test.describe('Tu cuenta', () => {
  test('con contraseña: renglón, código que no sale, código, contraseña nueva y el pase vencido', async ({ page }, info) => {
    const correo = cuentaCon(info);
    await entraConClave(page, correo);
    await ancho(page, anchosDe(info)[0]);
    await visit(page, '/cuenta');
    const renglon = page.getByRole('button', { name: /^Contraseña/ });
    await expect(renglon).toContainText('Cambiarla');
    await fotosEn(page, info, 'cuenta-renglon');

    // `j-cod`: el código no sale (sin internet): la hoja abre igual, con el error pegado a las casillas.
    await page.route('**/cuenta', (r) => (r.request().method() === 'POST' ? r.abort('failed') : r.continue()));
    await renglon.click();
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('heading', { name: 'Escribe tu código.' })).toBeVisible();
    await expect(hoja.getByText('Parece que no hay internet.')).toBeVisible();
    await fotosEn(page, info, 'cuenta-cod-sinred');
    await page.unroute('**/cuenta');
    await hoja.getByRole('button', { name: 'Cerrar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // El código, con teclado (las dos pantallas) y sin él.
    await renglon.click();
    await expect(hoja.getByRole('heading', { name: 'Escribe tu código.' })).toBeVisible();
    await expect(hoja.getByText('Parece que no hay internet.')).toHaveCount(0);
    await fotosEn(page, info, 'cuenta-codigo');
    if (info.project.name === 'alumna-telefono') await fotosConTeclado(page, 'cuenta-codigo');

    // La contraseña nueva.
    await escribirCodigo(page);
    await expect(hoja.getByRole('heading', { name: 'Tu contraseña nueva.' })).toBeVisible();
    await fotosEn(page, info, 'cuenta-contrasena');
    if (info.project.name === 'alumna-telefono') {
      await hoja.getByLabel('Contraseña nueva', { exact: true }).focus();
      await fotosConTeclado(page, 'cuenta-contrasena');
    }

    // `j-pas`: el pase venció mientras la escribía; al guardar, sale otro código y la hoja regresa al paso del código.
    await hoja.getByLabel('Contraseña nueva', { exact: true }).fill(CLAVE);
    await hoja.getByLabel('Escríbela otra vez', { exact: true }).fill(CLAVE);
    await pruebas(page, 'delete', correo);
    await hoja.getByRole('button', { name: 'Guardar contraseña' }).click();
    await expect(hoja.getByText('Te mandamos otro. Búscalo en Spam.')).toBeVisible();
    await expect(hoja.getByLabel('Tu código de 6 números')).toBeFocused();
    await fotosEn(page, info, 'cuenta-pas');
  });

  test('sin contraseña: el renglón «Crear una» y la hoja «Crea tu contraseña.»', async ({ page }, info) => {
    // Una alumna nueva (1 código); el de Tu cuenta es el 2.
    await alumnaLista(page, 'acceso-foto-sin');
    await ancho(page, anchosDe(info)[0]);
    await visit(page, '/cuenta');
    const renglon = page.getByRole('button', { name: /^Contraseña/ });
    await expect(renglon).toContainText('Crear una');
    await fotosEn(page, info, 'cuenta-renglon-crear');
    await renglon.click();
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('heading', { name: 'Escribe tu código.' })).toBeVisible();
    await escribirCodigo(page);
    await expect(hoja.getByRole('heading', { name: 'Crea tu contraseña.' })).toBeVisible();
    await fotosEn(page, info, 'cuenta-contrasena-crear');
  });
});

// Mis datos › Cambiar correo tras entrar con contraseña (caso 15): «Primero, tu código.» y el código del correo nuevo. La
// cuenta entra con contraseña (sin código) y pide uno al correo de hoy y otro al nuevo: un código por correo.
test.describe('caso 15', () => {
  test('«Primero, tu código.» y el código al correo nuevo, con y sin teclado', async ({ page }, info) => {
    await entraConClave(page, cuentaC15(info));
    await ancho(page, anchosDe(info)[0]);
    await visit(page, '/cuenta/datos');
    await page.getByRole('button', { name: 'Cambiar correo' }).click();
    const primero = page.getByRole('dialog', { name: 'Primero, tu código.' });
    await expect(primero).toBeVisible();
    await fotosEn(page, info, 'c15-primero');
    if (info.project.name === 'alumna-telefono') await fotosConTeclado(page, 'c15-primero');

    await escribirCodigo(page, CODIGO);
    const nuevo = page.getByRole('dialog', { name: 'Tu correo nuevo' });
    await expect(nuevo.getByLabel('Tu correo nuevo')).toBeVisible();
    await nuevo.getByLabel('Tu correo nuevo').fill(`acceso-foto-nuevo-${proyecto(info)}@prueba.mx`);
    await nuevo.getByRole('button', { name: 'Enviarme un código' }).click();
    const codigo = page.getByRole('dialog').filter({ hasText: 'Escribe tu código' });
    await expect(codigo.getByLabel('Tu código de 6 números')).toBeVisible();
    await fotosEn(page, info, 'c15-correo-nuevo-codigo');
    if (info.project.name === 'alumna-telefono') await fotosConTeclado(page, 'c15-correo-nuevo-codigo');
  });
});

import { expect, test, type Page, type Response, type TestInfo } from '@playwright/test';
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
// Cuentas: las de siempre de la base (scripts/e2e-prepare.ts), que no cambian la base de la red. El tope es de 5 códigos por
// correo cada 15 minutos y el reintento de la CI repite la prueba: por eso cada cuenta es de un solo proyecto
// (`acceso-<caso>-<telefono|computadora>`, o la Sofía de cada uno con la escena) y cada prueba manda un código como mucho a
// cada correo, así que ninguna pasa de 2 por corrida contando el reintento (la Sofía de la escena es de Tu cuenta y del
// caso 15: 2 por intento, 4 con el reintento). Donde la foto no es del código, se entra con contraseña o se fotografía sin
// sesión; los estados que siguen en la misma hoja se fotografían en ella misma, cambiando el ancho, no abriéndola otra vez.
// Sin la escena, la siembra no pone las cuentas `acceso-*` (no deben mover el número de alumnas nuevas de las fotos del panel).
test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_ESCENA_ACCESO, 'Solo con CAPTURAS=1 y CAPTURAS_ESCENA_ACCESO=1 (la Red las pone)');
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
/** `k-s4a`: los tres errores bajo un campo, con lo que escribe (el dibujo usa los mismos). */
const ERRORES_S4A = [
  { cual: 'filtrada', v1: 'pilates123', v2: 'pilates123', campo: 'Contraseña nueva', texto: 'Esa es muy conocida y fácil de adivinar. Elige otra.' },
  { cual: 'corta', v1: 'luma1', v2: 'luma1', campo: 'Contraseña nueva', texto: 'Muy corta: pon 8 caracteres o más.' },
  { cual: 'distinta', v1: 'Reformer2026', v2: 'Reformer2062', campo: 'Escríbela otra vez', texto: 'No son iguales. Revísalas.' },
] as const;

/**
 * Con la escena del dibujo de Tu cuenta (CAPTURAS_ESCENA_ACCESO y CAPTURAS_ESCENA_C15, scripts/e2e-datos-escena-acceso.ts: Sofía Martínez con
 * su paquete, su próxima clase y la contraseña) las fotos de Tu cuenta y del caso 15 usan a esa Sofía; sin ella, las cuentas de siempre.
 */
const ESCENA = !!process.env.CAPTURAS_ESCENA_ACCESO && !!process.env.CAPTURAS_ESCENA_C15;
const SOFIA = { telefono: 'sofia.martinez@cel.prueba.mx', computadora: 'sofia.martinez@prueba.mx' } as const;
const proyecto = (info: TestInfo) => info.project.name.replace('alumna-', '');
/** Los anchos de cada proyecto: 390 y 768 en el celular; 1280 en la computadora. */
const cuentaCon = (info: TestInfo) => (ESCENA ? SOFIA[proyecto(info) as keyof typeof SOFIA] : `acceso-cambia-${proyecto(info)}@prueba.mx`);
const cuentaC15 = (info: TestInfo) => (ESCENA ? SOFIA[proyecto(info) as keyof typeof SOFIA] : `acceso-c15-${proyecto(info)}@prueba.mx`);
/** El correo nuevo del caso 15: el del dibujo con la escena (los dos proyectos mandan un código; 2 por corrida, 4 con el reintento). */
const correoNuevo = (info: TestInfo) => (ESCENA ? 'sofi.mtz@prueba.mx' : `acceso-foto-nuevo-${proyecto(info)}@prueba.mx`);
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

/**
 * La respuesta de la acción que manda el código de Tu cuenta, al tocar el renglón: la única POST a /cuenta sin argumentos
 * (`[]`) que contestó bien. Sin las filas de depuración de React (`<n>:D…`): en `next dev` apuntan a otra fila que no viene en
 * el cuerpo, y repetida así la acción no terminaba nunca.
 */
async function respuestaDelEnvio(page: Page, tocar: () => Promise<void>) {
  const vistas: Response[] = [];
  const mira = (r: Response) => {
    if (r.request().method() === 'POST' && new URL(r.url()).pathname === '/cuenta') vistas.push(r);
  };
  page.on('response', mira);
  await tocar();
  await expect(page.getByRole('dialog')).toBeVisible();
  page.off('response', mira);
  const envios = [];
  for (const r of vistas) {
    if (r.request().postData() !== '[]') continue;
    const cuerpo = (await r.body()).toString('utf8');
    if (cuerpo.includes('"ok":true')) envios.push({ accion: r.request().headers()['next-action'], tipo: r.headers()['content-type'], cuerpo: cuerpo.split('\n').filter((l) => !/^[0-9a-f]+:D/.test(l)).join('\n') });
  }
  expect(envios, 'una sola respuesta de la acción que manda el código').toHaveLength(1);
  return envios[0];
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
  await hoja.getByLabel('Tu correo').fill('sofia.martinez@prueba.mx');
  await hoja.getByLabel('Tu contraseña', { exact: true }).fill(CLAVE);
  return hoja;
}

/**
 * La acción de esa página contesta `datos` sin llegar al servidor: el estado del envío es de toda la base y las demás fotos
 * mandan códigos.
 */
async function laAccionContesta(page: Page, ruta: string, datos: unknown) {
  await page.route(ruta, (r) =>
    r.request().method() === 'POST' ? r.fulfill({ status: 200, contentType: 'text/x-component', body: `0:{"a":"$@1","f":"","b":""}\n1:${JSON.stringify(datos)}\n` }) : r.continue(),
  );
}

// Los correos no están saliendo (acceso, página 3: `n-ent-*`, `n-cta-*` y `n-con-*`). El del equipo va en capturas-panel.spec.ts.
test.describe('hoy no están saliendo los correos', () => {
  const HOY = 'Hoy los correos no están saliendo.';
  const INSTAGRAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 300.0.0.0';

  for (const google of [true, false]) {
    test.describe(google ? 'con Google' : 'sin Google (dentro de Instagram)', () => {
      test.use(google ? {} : { userAgent: INSTAGRAM });
      const fin = google ? '' : '-sin-google';

      test('Entrar y Crea tu cuenta', async ({ page }, info) => {
        const abre = async () => {
          await visit(page, '/entrar');
          if (!google) await page.getByRole('button', { name: 'Prefiero seguir aquí con mi correo' }).click();
          return page.getByRole('dialog');
        };
        await page.route('**/email-otp/send-verification-otp', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ code: 'CORREOS_NO_SALEN', message: 'x' }) }));
        await laAccionContesta(page, '**/entrar', { ok: true, data: 'no-salen' });

        let hoja = await abre();
        await hoja.getByLabel('Tu correo').fill('sofia.martinez@prueba.mx');
        await hoja.getByRole('button', { name: /Entra con un código$/ }).click();
        await expect(hoja.getByText(HOY)).toBeVisible();
        await expect(hoja.getByRole('button', { name: /Entra con un código$/ })).toHaveCount(0);
        await fotosEn(page, info, `entrar-no-salen${fin}`);

        hoja = await abre();
        await hoja.getByRole('button', { name: /Crea tu cuenta$/ }).click();
        await hoja.getByLabel('Tu correo').fill('sofia.martinez@prueba.mx');
        await hoja.getByRole('button', { name: 'Continuar' }).click();
        await expect(hoja.getByText(HOY)).toBeVisible();
        await expect(hoja.getByRole('button', { name: 'Continuar' })).toBeDisabled();
        await fotosEn(page, info, `crea-no-salen${fin}`);
      });
    });
  }

  test('Tu cuenta › Contraseña', async ({ page }, info) => {
    await entraConClave(page, cuentaCon(info));
    await ancho(page, anchosDe(info)[0]);
    await visit(page, '/cuenta');
    await laAccionContesta(page, '**/cuenta', { ok: false, message: `${HOY} Inténtalo más tarde.` });
    await page.getByRole('button', { name: /^Contraseña/ }).click();
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByText(HOY)).toBeVisible();
    await expect(hoja.getByRole('link', { name: /^Escribir por WhatsApp/ })).toBeVisible();
    await fotosEn(page, info, 'cuenta-no-salen');
  });

  // Con el aviso puesto ningún mensaje ofrece el código (página 4, `q-e1-*`): el campo en tierra o la nota del reloj, solos.
  test('Entrar sin contraseña y con muchos intentos (página 4)', async ({ page }, info) => {
    await page.route('**/email-otp/send-verification-otp', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ code: 'CORREOS_NO_SALEN', message: 'x' }) }));
    await page.route('**/sign-in/email', (r) => r.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ code: 'TOO_MANY_REQUESTS', message: 'x' }) }));
    const abre = async () => {
      await visit(page, '/entrar');
      const hoja = page.getByRole('dialog');
      await hoja.getByLabel('Tu correo').fill('sofia.martinez@prueba.mx');
      await hoja.getByRole('button', { name: /Entra con un código$/ }).click();
      await expect(hoja.getByText(HOY)).toBeVisible();
      return hoja;
    };

    let hoja = await abre();
    await hoja.getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(hoja.getByLabel('Tu contraseña', { exact: true })).toHaveAttribute('aria-invalid', 'true');
    await fotosEn(page, info, 'entrar-no-salen-sin-clave');

    hoja = await abre();
    await hoja.getByLabel('Tu contraseña', { exact: true }).fill(CLAVE);
    await hoja.getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(hoja.getByText('Van varios intentos. Espera 15 minutos.')).toBeVisible();
    await expect(hoja.getByText(HOY)).toHaveCount(0);
    await fotosEn(page, info, 'entrar-no-salen-muchos');
  });

  // `q-e3-*`: con el aviso puesto, falla Google: un solo aviso y «Continuar» sigue apagado.
  test('Crea tu cuenta: falla Google (página 4)', async ({ page }, info) => {
    await laAccionContesta(page, '**/entrar', { ok: true, data: 'no-salen' });
    await page.route('**/sign-in/social', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'x' }) }));
    await visit(page, '/entrar');
    const hoja = page.getByRole('dialog');
    await hoja.getByRole('button', { name: /Crea tu cuenta$/ }).click();
    await hoja.getByLabel('Tu correo').fill('sofia.martinez@prueba.mx');
    await hoja.getByRole('button', { name: 'Continuar' }).click();
    await expect(hoja.getByText(HOY)).toBeVisible();
    await hoja.getByRole('button', { name: 'Crear mi cuenta con Google' }).click();
    await expect(hoja.getByText(`No pudimos entrar con Google: intenta de nuevo. ${HOY}`)).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Continuar' })).toBeDisabled();
    await fotosEn(page, info, 'crea-no-salen-google');
  });
});

// El tope de 10 códigos al día y «¿No te llega?» (acceso, página 4, `q-ent-*`, `q-cod-*` y `q-con-*`). Todo se contesta aquí:
// no sale ningún código de verdad.
test.describe('tope de códigos del día (página 4)', () => {
  const TOPE = 'Ya te mandamos varios códigos hoy. Pide otro después de las 7:00 PM.';
  const ENVIO = '**/email-otp/send-verification-otp';
  const json = (status: number, cuerpo: unknown) => ({ status, contentType: 'application/json', body: JSON.stringify(cuerpo) });

  async function pideElCodigo(page: Page) {
    await visit(page, '/entrar');
    const hoja = page.getByRole('dialog');
    await hoja.getByLabel('Tu correo').fill('sofia.martinez@prueba.mx');
    await hoja.getByRole('button', { name: /Entra con un código$/ }).click();
    return hoja;
  }

  test('Entrar: ya no sale el código', async ({ page }, info) => {
    await page.route(ENVIO, (r) => r.fulfill(json(429, { code: 'CODIGOS_DEL_DIA', message: TOPE })));
    const hoja = await pideElCodigo(page);
    await expect(hoja.getByText(TOPE)).toBeVisible();
    await expect(hoja.getByRole('link', { name: /^Escribir por WhatsApp/ })).toBeVisible();
    await fotosEn(page, info, 'entrar-tope-dia');
  });

  for (const cual of ['otro', 'tope'] as const) {
    test(`Entrar: pide otro código (${cual})`, async ({ page }, info) => {
      let envios = 0;
      await page.route(ENVIO, (r) => r.fulfill(cual === 'tope' && envios++ > 0 ? json(429, { code: 'CODIGOS_DEL_DIA', message: TOPE }) : json(200, { success: true })));
      await page.route('**/sign-in/email-otp', (r) => r.fulfill(json(400, { code: 'INVALID_OTP', message: 'x' })));
      const hoja = await pideElCodigo(page);
      await expect(hoja.getByRole('heading', { name: 'Escribe tu código.' })).toBeVisible();
      await escribirCodigo(page, '111111');
      await hoja.getByRole('button', { name: 'Enviarme otro código' }).click();
      await expect(hoja.getByRole('link', { name: /Escríbenos por WhatsApp/ })).toBeVisible();
      if (cual === 'tope') await expect(hoja.getByText(TOPE)).toBeVisible();
      else await expect(hoja.getByText(/^Reenviar en 0:/)).toBeVisible();
      await fotosEn(page, info, `codigo-${cual}`);
    });
  }

  test('Tu cuenta › Contraseña', async ({ page }, info) => {
    await entraConClave(page, cuentaCon(info));
    await ancho(page, anchosDe(info)[0]);
    await visit(page, '/cuenta');
    await laAccionContesta(page, '**/cuenta', { ok: false, message: TOPE });
    await page.getByRole('button', { name: /^Contraseña/ }).click();
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByText(TOPE)).toBeVisible();
    await expect(hoja.getByRole('link', { name: /^Escribir por WhatsApp/ })).toBeVisible();
    await fotosEn(page, info, 'cuenta-tope-dia');
  });
});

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
      await hoja.getByLabel('Tu correo').fill('sofia.martinez@prueba.mx');
      await hoja.getByLabel('Tu contraseña', { exact: true }).fill(CLAVE); // `j-ent-*-pausa`: la contraseña sigue escrita
      await hoja.getByRole('button', { name: /Entra con un código$/ }).click();
      await expect(hoja.getByText('Tu cuenta está en pausa. Escríbenos y lo vemos.')).toBeVisible();
      await foto(page, 'entrar-pausa');
      await page.unroute('**/email-otp/send-verification-otp');

      // `j-lcod`: el código no sale (sin internet): el error pegado a la liga.
      await page.route('**/email-otp/send-verification-otp', (r) => r.abort('failed'));
      await visit(page, '/entrar');
      hoja = page.getByRole('dialog');
      await hoja.getByLabel('Tu correo').fill('sofia.martinez@prueba.mx');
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

      await hoja.getByLabel('Tu correo').fill(ESCENA ? SOFIA[proyecto(info) as keyof typeof SOFIA] : 'acceso-con@prueba.mx'); // el dibujo: la Sofía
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
      await hoja.getByLabel('Tu correo').fill('sofi.mtz@prueba.mx');
      await hoja.getByRole('button', { name: 'Continuar' }).click();
      await expect(hoja.getByRole('heading', { name: 'Crea tu contraseña.' })).toBeVisible();
      await foto(page, 'crea-2');
    }
  });
});

// «Crea tu contraseña» y «Tu contraseña nueva» tras el código: con y sin teclado, y el pase vencido (`j-ven`). Una cuenta sin
// contraseña (Mariana) y una con ella (Valeria), de cada proyecto: un código cada una.
test.describe('tras el código', () => {
  const CASOS = [
    { quien: 'sin', cuenta: 'acceso-tras-sin', titulo: 'Crea tu contraseña.', teclado: true },
    { quien: 'con', cuenta: 'acceso-tras-con', titulo: 'Tu contraseña nueva.', teclado: true },
  ] as const;

  for (const { quien, cuenta, titulo, teclado } of CASOS) {
    test(`«${titulo}»: sin teclado, con teclado y con el pase vencido`, async ({ page }, info) => {
      const correo = `${cuenta}-${proyecto(info)}@prueba.mx`;
      await pruebas(page, 'put', correo);
      await visit(page, '/entrar');
      await pedirCodigo(page, correo);
      // `l-tec-cod`: el código de Entrar con teclado, vacío, a 390 y a 360 (una vez, en el celular).
      if (quien === 'sin' && info.project.name === 'alumna-telefono') {
        await page.getByLabel('Tu código de 6 números').focus();
        await fotosConTeclado(page, 'entrar-codigo');
      }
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

// Tu cuenta › Contraseña con contraseña (entra con ella, sin código): el renglón, el código que no sale, el código, la hoja,
// la hoja con un error y el teclado (`k-s4a`), `j-pas` (el pase venció: otro código) y «Tu sesión se cerró» (`k-s4b`). Un
// código: el de `j-pas` no sale de verdad (la foto es de la hoja, que solo lee la respuesta), y el aviso, sin sesión.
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

    // El código, con teclado (las dos pantallas) y sin él. La respuesta de la acción que lo manda se guarda para `j-pas`.
    const envio = await respuestaDelEnvio(page, () => renglon.click());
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

      // `k-s4a`: un error bajo un campo con el teclado a 360 × 740 (no cabe: se van las dos etiquetas), uno por error.
      const { ancho: w, alto, px } = TECLADOS[1];
      await page.setViewportSize({ width: w, height: alto });
      await conTeclado(page, 0);
      await conTeclado(page, px);
      for (const e of ERRORES_S4A) {
        const campo = hoja.getByLabel(e.campo, { exact: true });
        await hoja.getByLabel('Contraseña nueva', { exact: true }).fill(e.v1);
        await hoja.getByLabel('Escríbela otra vez', { exact: true }).fill(e.v2);
        await campo.press('Enter');
        await expect(hoja.getByText(e.texto)).toBeVisible();
        await campo.focus();
        await foto(page, `cuenta-contrasena-${e.cual}-teclado`);
        // El aire entre el botón y el teclado (el dibujo dice 12 px): se anota y se imprime.
        const caja = await hoja.getByRole('button', { name: 'Guardar contraseña' }).boundingBox();
        const aire = caja ? alto - px - (caja.y + caja.height) : NaN;
        info.annotations.push({ type: 'aire-teclado', description: `${e.cual}: ${aire.toFixed(1)} px` });
        console.log(`AIRE-TECLADO ${e.cual} 360: ${aire.toFixed(1)} px`);
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await conTeclado(page, 0);
    }

    // `j-pas`: el pase venció mientras la escribía; al guardar, sale otro código y la hoja regresa al paso del código. La
    // acción que lo manda contesta lo mismo que la primera vez, sin mandarlo (la cuenta no gasta un segundo código).
    await page.route('**/cuenta', (r) =>
      r.request().method() === 'POST' && r.request().headers()['next-action'] === envio.accion ? r.fulfill({ status: 200, contentType: envio.tipo, body: envio.cuerpo }) : r.continue(),
    );
    await hoja.getByLabel('Contraseña nueva', { exact: true }).fill(CLAVE);
    await hoja.getByLabel('Escríbela otra vez', { exact: true }).fill(CLAVE);
    await pruebas(page, 'delete', correo);
    await hoja.getByRole('button', { name: 'Guardar contraseña' }).click();
    await expect(hoja.getByText('Te mandamos otro. Búscalo en Spam.')).toBeVisible();
    await expect(hoja.getByLabel('Tu código de 6 números')).toBeFocused();
    await fotosEn(page, info, 'cuenta-pas');
    await page.unroute('**/cuenta');

    // `k-s4b`: la sesión se cerró y pide el código: la hoja abre en «Tu sesión se cerró.» con «Entrar».
    await hoja.getByRole('button', { name: 'Cerrar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.context().clearCookies();
    await renglon.click();
    await expect(page.getByRole('dialog').getByRole('heading', { name: 'Tu sesión se cerró.' })).toBeVisible();
    await fotosEn(page, info, 'cuenta-sesion-cerrada');
  });

  test('sin contraseña: el renglón «Crear una» y la hoja «Crea tu contraseña.»', async ({ page }, info) => {
    // Una alumna nueva (1 código); el de Tu cuenta es el 2. Otra en el reintento: la de antes ya gastó los suyos.
    await alumnaLista(page, `acceso-foto-sin${info.retry ? `-r${info.retry}` : ''}`);
    await ancho(page, anchosDe(info)[0]);
    await visit(page, '/cuenta');
    const renglon = page.getByRole('button', { name: /^Contraseña/ });
    await expect(renglon).toContainText('Crear una');
    await fotosEn(page, info, 'cuenta-renglon-crear');
    await renglon.click();
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('heading', { name: 'Escribe tu código.' })).toBeVisible();
    // `k-c15-*-intentos`: los intentos se acaban (casillas apagadas y «Enviarme otro código»), con códigos de verdad que no son.
    const otro = hoja.getByRole('button', { name: 'Enviarme otro código' });
    for (let i = 0; i < 8 && !(await otro.isVisible()); i++) {
      await escribirCodigo(page, i % 2 ? '111111' : '222222');
      await page.waitForTimeout(1500);
    }
    await expect(otro).toBeVisible();
    await fotosEn(page, info, 'cuenta-codigo-intentos');
    await otro.click();
    await expect(otro).toHaveCount(0);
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
    await nuevo.getByLabel('Tu correo nuevo').fill(correoNuevo(info));
    await nuevo.getByRole('button', { name: 'Enviarme un código' }).click();
    const codigo = page.getByRole('dialog').filter({ hasText: 'Escribe tu código' });
    await expect(codigo.getByLabel('Tu código de 6 números')).toBeVisible();
    await fotosEn(page, info, 'c15-correo-nuevo-codigo');
    if (info.project.name === 'alumna-telefono') await fotosConTeclado(page, 'c15-correo-nuevo-codigo');

    // `k-s4b` en Mis datos: la sesión se cerró y manda «Tu correo nuevo» (el código de hoy ya se probó: abre ahí).
    await codigo.getByRole('button', { name: 'Cerrar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.context().clearCookies();
    await page.getByRole('button', { name: 'Cambiar correo' }).click();
    await nuevo.getByLabel('Tu correo nuevo').fill(correoNuevo(info));
    await nuevo.getByRole('button', { name: 'Enviarme un código' }).click();
    await expect(page.getByRole('dialog').getByRole('heading', { name: 'Tu sesión se cerró.' })).toBeVisible();
    await fotosEn(page, info, 'datos-sesion-cerrada');
  });
});

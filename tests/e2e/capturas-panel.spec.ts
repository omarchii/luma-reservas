import { devices, expect, test, type Page, type TestInfo } from '@playwright/test';
import { CLAVE_CAMPANA } from '../../src/lib/panel/campanita';
import { cargarDiferidas, fotoFija } from './capturas-comun';
import { COACH, DUENA, HORIZONTAL, PHOTO_SRC, inicioListo, sinHuesos, uploadPhoto, visit } from './helpers';

// Capturas del panel de producción, como red de la base compartida (paso 0 del inventario,
// research\revisiones\inventario-base-compartida-2026-12-06.md, §8): antes de tocar tokens o piezas,
// se sacan aquí y después se comparan con `pnpm capturas:comparar <antes> <después>`. `pnpm red panel [--base]` las corre
// en el contenedor a una hora fija y las compara con fidelidad/base/panel.
// No corren con las demás pruebas: solo con CAPTURAS=1. Quedan en fidelidad/panel/<ancho>/ (no va a git);
// CAP_SALIDA cambia la carpeta (por ejemplo, fidelidad/panel-antes para la línea de base).
// Anchos de DESIGN_RULES §11: el teléfono a 390; la computadora a 1024, 1280 y 1440; con CAP_768=1, también el teléfono a 768.
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
// El servidor de desarrollo compila cada pantalla la primera vez que se abre.
test.setTimeout(240_000);

const SALIDA = process.env.CAP_SALIDA ?? 'fidelidad/panel';
const ALTO = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 } as const;
type Ancho = keyof typeof ALTO;

/** Los anchos que le tocan a este proyecto: el teléfono, 390; la computadora, los tres de escritorio. */
function anchosDe(info: TestInfo): Ancho[] {
  if (info.project.name === 'telefono') return process.env.CAP_768 ? [390, 768] : [390];
  if (info.project.name === 'computadora') return [1024, 1280, 1440];
  return [];
}

async function foto(page: Page, ancho: Ancho, nombre: string) {
  await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, { fullPage: true });
}

/**
 * Desde arriba y sin el ratón encima. Cuando Playwright reintenta un toque (el botón todavía se acomodaba) desplaza la página,
 * y la foto entera salía a veces con el menú y la columna a media página.
 */
async function desdeArriba(page: Page) {
  await page.mouse.move(1, 1);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
}

/** Cada pantalla del recorrido, a cada ancho del proyecto. `abrir` deja la pantalla lista para la foto. */
async function recorrer(page: Page, info: TestInfo, pasos: [string, () => Promise<void>][]) {
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    for (const [nombre, abrir] of pasos) {
      await abrir();
      await foto(page, ancho, nombre);
    }
  }
}

/**
 * El Inicio, con su saludo y sin la campanita: la primera vez de la sesión se mece hasta 1.4 s después de abrir y la foto
 * la tomaba a medias. Con su marca puesta de antes, no se mece.
 */
async function abrirInicio(page: Page) {
  await page.addInitScript((clave) => sessionStorage.setItem(clave, '1'), CLAVE_CAMPANA);
  await visit(page, '/panel');
  await inicioListo(page);
  await cargarDiferidas(page);
}

/** La primera ficha de una lista (`/panel/equipo/<id>` o `/panel/usuarios/<id>`), sin «nueva» ni solicitudes. */
async function primeraFicha(page: Page, lista: 'equipo' | 'usuarios') {
  await visit(page, `/panel/${lista}`);
  await sinHuesos(page);
  const href = await page.evaluate((base) => {
    const re = new RegExp(`^/panel/${base}/(?!nueva$|solicitudes/)[^/?#]+$`);
    return [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href') ?? '').find((h) => re.test(h)) ?? null;
  }, lista);
  expect(href, `una ficha en /panel/${lista}`).not.toBeNull();
  return href!;
}

test.describe('sin sesión', () => {
  test('Entrar y Olvidé mi contraseña', async ({ page }, info) => {
    test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
    await recorrer(page, info, [
      ['entrar', async () => void (await page.goto('/entrar'))],
      ['olvide-mi-contrasena', async () => void (await page.goto('/olvide-mi-contrasena'))],
    ]);
  });

  // Los correos no están saliendo (acceso, página 3, `n-equ-*`).
  test('Olvidé mi contraseña: hoy no están saliendo los correos', async ({ page }, info) => {
    test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
    await page.route('**/api/auth/request-password-reset', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ code: 'CORREOS_NO_SALEN', message: 'x' }) }));
    const abrir = async () => {
      // Sin la marca de `visit` (es del panel): se toca hasta que la página ya responde.
      await expect(async () => {
        await page.goto('/olvide-mi-contrasena');
        await page.getByLabel('Correo').fill('ross.coach@prueba.mx');
        await page.getByRole('button', { name: 'Mandar el enlace' }).click();
        await expect(page.getByText('Hoy los correos no están saliendo.')).toBeVisible({ timeout: 5_000 });
      }).toPass();
      await desdeArriba(page);
    };
    await recorrer(page, info, [['olvide-mi-contrasena-no-salen', abrir]]);
  });

  // El tope de enlaces de un correo y «Te lo mandamos» (acceso, página 4, `q-etp-*` y `q-etm-*`).
  for (const [nombre, status, cuerpo, texto] of [
    ['olvide-mi-contrasena-tope', 429, { code: 'ENLACES_DEL_DIA', message: 'x' }, 'Ya van varios enlaces para ese correo.'],
    ['olvide-mi-contrasena-enviado', 200, { status: true }, 'Si no te llega, contacta a Soporte.'],
  ] as const) {
    test(`Olvidé mi contraseña (página 4): ${nombre}`, async ({ page }, info) => {
      test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
      await page.route('**/api/auth/request-password-reset', (r) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(cuerpo) }));
      const abrir = async () => {
        await expect(async () => {
          await page.goto('/olvide-mi-contrasena');
          await page.getByLabel('Correo').fill('ross.coach@prueba.mx');
          await page.getByRole('button', { name: 'Mandar el enlace' }).click();
          await expect(page.getByText(texto)).toBeVisible({ timeout: 5_000 });
        }).toPass();
        await desdeArriba(page);
      };
      await recorrer(page, info, [[nombre, abrir]]);
    });
  }
});

test.describe('dueña', () => {
  test.use({ storageState: DUENA });

  test('las pantallas de configuración', async ({ page }, info) => {
    test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
    const equipo = await primeraFicha(page, 'equipo');
    const usuario = await primeraFicha(page, 'usuarios');
    const ir = (ruta: string) => async () => visit(page, ruta);
    // Permisos tiene su «Cargando» con forma: la foto, ya con las personas.
    const abrirUsuarios = async () => {
      await visit(page, '/panel/usuarios');
      await sinHuesos(page);
    };
    await recorrer(page, info, [
      ['inicio', () => abrirInicio(page)],
      ['ajustes', ir('/panel/ajustes')],
      ['estudio', ir('/panel/estudio')],
      ['galeria', ir('/panel/galeria')],
      ['equipo', ir('/panel/equipo')],
      ['equipo-ficha', ir(equipo)],
      ['equipo-nueva', ir('/panel/equipo/nueva')],
      ['usuarios', abrirUsuarios],
      ['usuarios-ficha', ir(usuario)],
      ['usuarios-nueva', ir('/panel/usuarios/nueva')],
      ['mi-perfil', ir('/panel/mi-perfil')],
      ['cuenta', ir('/panel/cuenta')],
      ['avisos', ir('/panel/avisos')],
      ['publicar', ir('/panel/publicar')],
    ]);
  });

  // 4.11: la hoja del celular y el cuadro de computadora, con su pista.
  test('las piezas: la hoja en el celular y el cuadro en computadora, con su pista', async ({ page }, info) => {
    test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      if (ancho === 390) {
        // En el celular «Agregar al equipo» es un enlace a una página (team-list.tsx): la hoja que sí sube es la de «Cambiar contacto» de Estudio.
        await visit(page, '/panel/estudio');
        await page.getByRole('button', { name: 'Cambiar contacto' }).click();
        await expect(page.getByRole('dialog', { name: 'Contacto' })).toBeVisible();
        await foto(page, ancho, 'hoja-estudio');
      } else {
        // En computadora, el cuadro de 460 con su pista (el botón del celular está escondido: max-lg:hidden).
        await visit(page, '/panel/equipo');
        await page.getByRole('button', { name: 'Agregar al equipo' }).click();
        await expect(page.getByRole('dialog', { name: 'Agregar al equipo' })).toBeVisible();
        await foto(page, ancho, 'hoja-agregar');
      }
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
  });

  // 5.8: los estados nuevos de Estudio, Galería y la ficha del equipo (cada uno abre y cierra lo suyo). Los que necesitan
  // una foto o un cambio por publicar van al final del archivo.
  test('los estados nuevos de la primera mitad del paso 5', async ({ page }, info) => {
    test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
    const equipo = await primeraFicha(page, 'equipo');
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      // Estudio: la hoja de «Cambiar contacto».
      await visit(page, '/panel/estudio');
      await page.getByRole('button', { name: 'Cambiar contacto' }).click();
      await expect(page.getByRole('dialog', { name: 'Contacto' })).toBeVisible();
      // Al tocar «Cambiar contacto», Playwright a veces baja la página 205 px y el velo sale corrido en la foto entera.
      await desdeArriba(page);
      await foto(page, ancho, 'estudio-hoja');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);

      // Galería: la primera foto elegida, sin foto todavía (a 1024, con el menú abierto, es la de la columna).
      await visit(page, '/panel/galeria');
      await page.getByRole('region', { name: 'Las fotos de Inicio' }).getByRole('button').first().click();
      // La columna siempre está («Toca una foto»): que se eligió lo dice su botón.
      await expect(page.getByRole('button', { name: /^Elegir (otra )?foto$/ })).toBeVisible();
      await desdeArriba(page);
      await foto(page, ancho, 'galeria-elegida');

      // La ficha: «¿Quitar a … del equipo?», y se cierra con «No».
      await visit(page, equipo);
      await page.getByRole('button', { name: 'Quitar del equipo' }).click();
      await expect(page.getByRole('dialog', { name: /^¿Quitar a / })).toBeVisible();
      await foto(page, ancho, 'equipo-ficha-quitar');
      await page.getByRole('button', { name: 'No', exact: true }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
  });

  test('el armazón: el buscador en la computadora', async ({ page }, info) => {
    // En el teléfono ya no hay «Más» que abrir: sin la pantalla de Alumnas nadie tiene más de cuatro partes (barraDe).
    test.skip(info.project.name !== 'computadora', 'Solo computadora');
    // La foto de la página entera le cambia el ancho a la ventana por un instante (`matchMedia` avisa «menos de 1024» y luego
    // «1024 o más»). Con la máquina ocupada, el buscador alcanzaba a oír el primero y se cerraba, como debe al pasar a
    // teléfono: la foto salía sin él. Aquí el ancho no cambia con la página abierta: no se oyen esos avisos.
    await page.addInitScript(() => {
      const oir = MediaQueryList.prototype.addEventListener;
      MediaQueryList.prototype.addEventListener = function (this: MediaQueryList, tipo: string, ...resto: [EventListenerOrEventListenerObject, (boolean | AddEventListenerOptions)?]) {
        if (tipo !== 'change') oir.call(this, tipo, ...resto);
      };
    });
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, '/panel');
      await inicioListo(page);
      await cargarDiferidas(page);
      await page.getByRole('region', { name: 'Barra de arriba' }).getByRole('button', { name: /^Buscar/ }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await foto(page, ancho, 'armazon-buscador');
      await page.keyboard.press('Escape');
    }
  });

  // 5.10: los estados de la segunda mitad del paso 5 que no salían en la red (la campana tocada y «Ver como»).
  test('lo de cada persona: la campana y «Ver como»', async ({ page }, info) => {
    test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, '/panel');
      await inicioListo(page);
      await cargarDiferidas(page);
      // En computadora la campana despliega los avisos; en el teléfono lleva a Avisos.
      await page.getByLabel(/^Avisos, /).locator('visible=true').click();
      await expect(page.getByRole('heading', { name: 'Avisos', exact: true }).first()).toBeVisible();
      await foto(page, ancho, 'avisos-campana');
      await page.keyboard.press('Escape');
    }
    // «Ver como»: Gerencia mira el panel de la coach. El único botón de la tarjeta la regresa.
    await visit(page, '/panel/usuarios');
    await page.getByRole('link', { name: /Coach Prueba/ }).click();
    await page.getByRole('button', { name: 'Ver el panel como Coach Prueba' }).click();
    await expect(page).toHaveURL(/\/panel$/);
    const tarjeta = page.getByRole('region', { name: 'Ver como' });
    try {
      for (const ancho of anchosDe(info)) {
        await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
        await visit(page, '/panel');
        await inicioListo(page);
        await cargarDiferidas(page);
        await foto(page, ancho, 'ver-como');
      }
    } finally {
      await tarjeta.getByRole('button').click();
      await expect(tarjeta).toHaveCount(0);
    }
  });

  test('el armazón: el menú cerrado a íconos', async ({ page, context }, info) => {
    test.skip(info.project.name !== 'computadora', 'Solo computadora');
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, '/panel/ajustes');
      await page.getByRole('button', { name: 'Cerrar el menú' }).click();
      await expect(page.getByRole('button', { name: 'Abrir el menú' })).toHaveAttribute('aria-expanded', 'false');
      await foto(page, ancho, 'ajustes-menu-cerrado');
      await page.getByRole('button', { name: 'Abrir el menú' }).click();
    }
    await context.clearCookies({ name: 'luma_menu' });
  });
});

test.describe('coach', () => {
  test.use({ storageState: COACH });

  test('Inicio y Mi perfil de la coach', async ({ page }, info) => {
    test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
    await recorrer(page, info, [
      ['coach-inicio', () => abrirInicio(page)],
      ['coach-mi-perfil', async () => visit(page, '/panel/mi-perfil')],
      // 5.10: la Cuenta de la coach y una pantalla que no puede abrir («sin acceso»).
      ['coach-cuenta', async () => visit(page, '/panel/cuenta')],
      ['coach-sin-acceso', async () => visit(page, '/panel/estudio')],
    ]);
  });
});

test.describe('coach, sus avisos', () => {
  test.use({ storageState: COACH });

  // Trae dos sin leer (e2e-prepare.ts); ver la lista no los marca.
  test('la pantalla en el celular y el desplegable en computadora', async ({ page }, info) => {
    test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await abrirInicio(page);
      await page.getByLabel('Avisos, 2 sin leer', { exact: true }).locator('visible=true').click();
      const lista = info.project.name === 'telefono' ? page.getByRole('main') : page.getByRole('dialog', { name: 'Avisos' });
      await expect(lista.getByRole('button', { name: /^Sin leer: / })).toHaveCount(2);
      await foto(page, ancho, 'coach-avisos');
    }
  });
});

// Lo que necesita una foto y un cambio por publicar: lo crea la prueba y se queda en la base (también sale en la actividad
// del Inicio). Por eso va al final del archivo y solo en `telefono`, el último proyecto, que toma también los anchos de
// computadora en su propia ventana. Si algo falta, la prueba falla: nada se salta.
test.describe('dueña, con cambios por publicar', () => {
  test.use({ storageState: DUENA });

  test('Publicar con cambios y Galería con una foto', async ({ page, browser, baseURL }, info) => {
    test.skip(info.project.name !== 'telefono', 'Solo en el último proyecto: deja cambios en la base');
    const escritorio = await browser.newContext({ ...devices['Desktop Chrome'], baseURL, locale: 'es-MX', storageState: DUENA });
    try {
      const compu = await escritorio.newPage();
      const primera = (p: Page) => p.getByRole('region', { name: 'Las fotos de Inicio' }).getByRole('button').first();
      await compu.setViewportSize({ width: 1280, height: ALTO[1280] });
      await visit(compu, '/panel/galeria');
      await primera(compu).click();
      await uploadPhoto(compu.getByRole('complementary', { name: 'La foto elegida' }), HORIZONTAL);
      await expect(compu.locator('[data-sonner-toast]').filter({ hasText: 'Cambiaste la foto' })).toBeVisible();
      await expect(primera(compu).locator('img')).toHaveAttribute('src', PHOTO_SRC);
      await visit(compu, '/panel/estudio');
      await compu.getByRole('button', { name: 'Cambiar contacto' }).click();
      const contacto = compu.getByRole('dialog', { name: 'Contacto' });
      // Son dos cambios: el teléfono y el WhatsApp, que es el mismo número.
      await contacto.getByLabel('Teléfono').fill('+52 998 123 4567');
      await contacto.getByRole('button', { name: 'Guardar' }).click();
      await expect(contacto).toBeHidden();

      const ventanas: [Page, Ancho][] = [
        ...anchosDe(info).map((a): [Page, Ancho] => [page, a]),
        ...([1024, 1280, 1440] as const).map((a): [Page, Ancho] => [compu, a]),
      ];
      for (const [p, ancho] of ventanas) {
        await p.setViewportSize({ width: ancho, height: ALTO[ancho] });
        await visit(p, '/panel/publicar');
        await expect(p.getByRole('heading', { level: 2, name: '3 cambios por publicar' })).toBeVisible();
        // El historial se pide desde el navegador al abrir: sin esperarlo, la foto salía a veces sin él (Red 51134203529).
        await expect(p.getByRole('heading', { level: 2, name: 'Lo que se ha publicado' })).toBeVisible();
        await foto(p, ancho, 'publicar-cambios');
        await p.getByRole('button', { name: /^Regresar: / }).first().click();
        await expect(p.getByRole('dialog', { name: '¿Regresar este cambio?' })).toBeVisible();
        await foto(p, ancho, 'publicar-regresar');

        await visit(p, '/panel/galeria');
        await primera(p).click();
        await expect(p.getByRole('button', { name: 'Elegir otra foto' })).toBeVisible();
        await desdeArriba(p);
        await foto(p, ancho, 'galeria-con-foto');
        // En la misma pantalla solo donde hay columna; en el celular el recortador abre su hoja.
        if (p === compu) {
          await p.getByRole('complementary', { name: 'La foto elegida' }).getByRole('button', { name: /^Acomodar / }).click();
          await expect(p.getByRole('group', { name: /^Acomodar la foto/ })).toBeVisible();
          await expect(p.getByRole('button', { name: 'Guardar', exact: true })).toBeEnabled();
          await desdeArriba(p);
          await foto(p, ancho, 'galeria-acomodar');
        }
      }
    } finally {
      await escritorio.close();
    }
  });
});

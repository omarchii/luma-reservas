import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { CLAVE_CAMPANA } from '../../src/lib/panel/campanita';
import { fotoFija } from './capturas-comun';
import { COACH, DUENA, visit } from './helpers';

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
  await expect(page.getByRole('heading', { level: 1, name: /^Buen(os días|as tardes|as noches), / })).toBeVisible();
}

/** La primera ficha de una lista (`/panel/equipo/<id>` o `/panel/usuarios/<id>`), sin «nueva» ni solicitudes. */
async function primeraFicha(page: Page, lista: 'equipo' | 'usuarios') {
  await visit(page, `/panel/${lista}`);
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
});

test.describe('dueña', () => {
  test.use({ storageState: DUENA });

  test('las pantallas de configuración', async ({ page }, info) => {
    test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
    const equipo = await primeraFicha(page, 'equipo');
    const usuario = await primeraFicha(page, 'usuarios');
    const ir = (ruta: string) => async () => visit(page, ruta);
    await recorrer(page, info, [
      ['inicio', () => abrirInicio(page)],
      ['ajustes', ir('/panel/ajustes')],
      ['estudio', ir('/panel/estudio')],
      ['galeria', ir('/panel/galeria')],
      ['equipo', ir('/panel/equipo')],
      ['equipo-ficha', ir(equipo)],
      ['equipo-nueva', ir('/panel/equipo/nueva')],
      ['usuarios', ir('/panel/usuarios')],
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

  // 5.8: los estados nuevos de Estudio, Galería, Publicar y la ficha del equipo (cada uno abre y cierra lo suyo).
  test('los estados nuevos de la primera mitad del paso 5', async ({ page }, info) => {
    test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
    const equipo = await primeraFicha(page, 'equipo');
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      // Estudio: la hoja de «Cambiar contacto».
      await visit(page, '/panel/estudio');
      await page.getByRole('button', { name: 'Cambiar contacto' }).click();
      await expect(page.getByRole('dialog', { name: 'Contacto' })).toBeVisible();
      await foto(page, ancho, 'estudio-hoja');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);

      // Galería: la primera foto elegida (a 1024, con el menú abierto, es la de la columna) y, donde hay columna, «Acomodar».
      await visit(page, '/panel/galeria');
      await page.getByRole('region', { name: 'Las fotos de Inicio' }).getByRole('button').first().click();
      await expect(page.getByRole('complementary', { name: 'La foto elegida' }).or(page.getByRole('dialog')).first()).toBeVisible();
      await foto(page, ancho, 'galeria-elegida');
      if (ancho !== 390) {
        const acomodar = page.getByRole('complementary', { name: 'La foto elegida' }).getByRole('button', { name: /^Acomodar / });
        if (await acomodar.count()) {
          await acomodar.click();
          await expect(page.getByRole('group', { name: /^Acomodar la foto/ })).toBeVisible();
          await foto(page, ancho, 'galeria-acomodar');
        }
      }

      // Publicar: «¿Regresar este cambio?», si hay cambios por publicar.
      await visit(page, '/panel/publicar');
      const regresar = page.getByRole('button', { name: /^Regresar: / }).first();
      if (await regresar.count()) {
        await regresar.click();
        await expect(page.getByRole('dialog', { name: '¿Regresar este cambio?' })).toBeVisible();
        await foto(page, ancho, 'publicar-regresar');
        await page.getByRole('button', { name: 'No, dejarlo' }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
      }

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
    // En el teléfono ya no hay «Más» que abrir: con Clases y Alumnas sin pantalla nadie tiene más de cuatro partes (barraDe).
    test.skip(info.project.name !== 'computadora', 'Solo computadora');
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, '/panel');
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

import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { COACH, DUENA, visit } from './helpers';

// Capturas del panel de producción, como red de la base compartida (paso 0 del inventario,
// research\revisiones\inventario-base-compartida-2026-12-06.md, §8): antes de tocar tokens o piezas,
// se sacan aquí y después se comparan con `pnpm capturas:comparar <antes> <después>`.
// No corren con las demás pruebas: solo con CAPTURAS=1. Quedan en fidelidad/panel/<ancho>/ (no va a git);
// CAP_SALIDA cambia la carpeta (por ejemplo, fidelidad/panel-antes para la línea de base).
// Anchos de DESIGN_RULES §11: el teléfono a 390; la computadora a 1024, 1280 y 1440.
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
// El servidor de desarrollo compila cada pantalla la primera vez que se abre.
test.setTimeout(240_000);

const SALIDA = process.env.CAP_SALIDA ?? 'fidelidad/panel';
const ALTO = { 390: 844, 1024: 768, 1280: 800, 1440: 900 } as const;
type Ancho = keyof typeof ALTO;

/** Los anchos que le tocan a este proyecto: el teléfono, 390; la computadora, los tres de escritorio. */
function anchosDe(info: TestInfo): Ancho[] {
  if (info.project.name === 'telefono') return [390];
  if (info.project.name === 'computadora') return [1024, 1280, 1440];
  return [];
}

/** Espera a que carguen las fotos y a que la página deje de moverse. */
async function quieta(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    // Las diferidas (loading=lazy) fuera de la vista no cargan solas: no se esperan.
    const pendientes = [...document.images].filter((img) => !img.complete && img.loading !== 'lazy');
    await Promise.all(
      pendientes.map(
        (img) =>
          new Promise((ok) => {
            img.addEventListener('load', ok, { once: true });
            img.addEventListener('error', ok, { once: true });
          }),
      ),
    );
  });
  await page.waitForTimeout(800);
}

/**
 * Lo que cambia con el reloj y no con el código, escrito igual en todas las corridas (solo en la página
 * capturada; la app no se toca): horas («3:12 a. m.», «hoy, 03:12»), «hace 5 min», fechas, el día de la
 * semana y el saludo según la hora. Así una corrida de otro día u otra hora sale igual.
 */
async function sinReloj(page: Page) {
  await page.evaluate(() => {
    const MESES = 'enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|ene|feb|mar|abr|may|jun|jul|ago|sep|sept|oct|nov|dic';
    const DIAS = 'lunes|martes|miércoles|jueves|viernes|sábado|domingo';
    const cambios: [RegExp, string][] = [
      [/\b\d{1,2}:\d{2}\b/g, '12:00'],
      [/\bhace \d+ (?:segundos?|minutos?|min|horas?|h|días?)\b/gi, 'hace 1 min'],
      [new RegExp(`\\b(?:${DIAS}),? \\d{1,2} de (?:${MESES})\\b`, 'gi'), 'lunes 7 de diciembre'],
      [new RegExp(`\\b\\d{1,2} (?:de )?(?:${MESES})\\.?(?: (?:de )?\\d{4})?\\b`, 'gi'), '7 de diciembre'],
      [/\bBuen(?:os días|as tardes|as noches)\b/g, 'Buenos días'],
    ];
    const recorrido = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = recorrido.nextNode(); n; n = recorrido.nextNode()) {
      const antes = n.nodeValue ?? '';
      const despues = cambios.reduce((t, [re, por]) => t.replace(re, por), antes);
      if (despues !== antes) n.nodeValue = despues;
    }
  });
}

/**
 * «Lo último que pasó» (Inicio): los sucesos del arranque comparten la hora y salen en cualquier orden. Ya sin reloj,
 * se ordenan por su texto (solo en la captura): la lista sigue en la red, con sus letras y sus líneas.
 */
async function ultimoEnOrden(page: Page) {
  await page.evaluate(() => {
    for (const ul of document.querySelectorAll('section[aria-labelledby="actividad-t"] ul')) {
      const filas = [...ul.children].sort((a, b) => (a.textContent ?? '').localeCompare(b.textContent ?? ''));
      ul.append(...filas);
    }
  });
}

async function foto(page: Page, ancho: Ancho, nombre: string) {
  await quieta(page);
  await sinReloj(page);
  await ultimoEnOrden(page);
  await page.screenshot({ path: `${SALIDA}/${ancho}/${nombre}.png`, fullPage: true, animations: 'disabled', caret: 'hide' });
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
      ['inicio', ir('/panel')],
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

  test('el armazón: «Más» en el teléfono y el buscador en la computadora', async ({ page }, info) => {
    test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, '/panel');
      if (ancho === 390) {
        await page.getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name: /^Más/ }).click();
        await expect(page.getByRole('dialog', { name: 'Más' })).toBeVisible();
        await foto(page, ancho, 'armazon-mas');
      } else {
        await page.getByRole('region', { name: 'Barra de arriba' }).getByRole('button', { name: /^Buscar/ }).click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await foto(page, ancho, 'armazon-buscador');
      }
      await page.keyboard.press('Escape');
    }
  });
});

test.describe('coach', () => {
  test.use({ storageState: COACH });

  test('Inicio y Mi perfil de la coach', async ({ page }, info) => {
    test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
    await recorrer(page, info, [
      ['coach-inicio', async () => visit(page, '/panel')],
      ['coach-mi-perfil', async () => visit(page, '/panel/mi-perfil')],
    ]);
  });
});

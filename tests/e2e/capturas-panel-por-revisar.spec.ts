import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija } from './capturas-comun';
import { DUENA, visit } from './helpers';

// «Por revisar» y la hoja «Ya lo revisé» (T4 del plan de las pantallas de la compra en el panel), para ponerlas junto al
// dibujo `p16rev-cel`, `p16rev-tab` y `p16rev-pc` (DIBUJO-q §3 y §4). El muestrario arma la escena del dibujo
// (src/app/panel/muestrario/por-revisar/page.tsx: Regina Canul, Mariana Ortiz, Karla Sosa, «No sabemos de quién es», Sofía
// Herrera; lo ya revisado de Paola Rivero, el pago no reconocido y Elena Koh), así que no pide datos sembrados. Las doce
// frases nuevas (R1), junto a `p16fr-cel`, `p16fr-tab` y `p16fr-pc` con su control `cuales` (DIBUJO-s §3; p16b.js), salen
// del mismo muestrario (`vista=frases`). «Ya se devolvió» (`vista=devuelto`), junto a `p16dv-cel`, `p16dv-tab` y `p16dv-pc`
// (DIBUJO-v, p16d.js): cada foto se llama `por-revisar-devuelto-<paso>` como el `paso` del dibujo, o como su control. Solo con CAPTURAS=1. La página de verdad sale con lo que haya en la base y depende
// del orden de las demás pruebas: no va a la Red; solo a mano, con CAPTURAS_POR_REVISAR_PAGINA=1 (como la tira larga de la
// alumna con E2E_ABRE_DIAS).
// Quedan en fidelidad/panel/<ancho>/por-revisar-*.png (no va a git; CAP_SALIDA cambia la carpeta).
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
// El servidor de desarrollo compila cada pantalla la primera vez que se abre.
test.setTimeout(300_000);
test.use({ storageState: DUENA });

const SALIDA = process.env.CAP_SALIDA ?? 'fidelidad/panel';
const ALTO: Record<number, number> = { 390: 844, 600: 960, 768: 1024, 1023: 768, 1024: 768, 1280: 800, 1440: 900 };
/** El muestrario a 390 × 844, 768 y 1280, como el dibujo; la página de verdad, además, en las orillas de cada ancho. */
const muestrarioDe = (info: TestInfo): number[] => (info.project.name === 'telefono' ? [390, 768] : info.project.name === 'computadora' ? [1280] : []);
/** Las vistas principales (la lista, «Ya revisado» y vacía, sin las hojas) también a 1024 y 1440, las orillas de computadora. */
const orillasDe = (info: TestInfo): number[] => (info.project.name === 'computadora' ? [1024, 1440] : []);
const PRINCIPALES = new Set(['porrevisar', 'revisado', 'vacia']);
const paginaDe = (info: TestInfo): number[] => (info.project.name === 'telefono' ? [390, 600, 768, 1023] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);

/** La página entera, con la ventana tan alta como ella (lo que entra suave bajo la ventana saldría sin pintar). */
async function foto(page: Page, ancho: number, nombre: string, horas = false) {
  const alto = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: ancho, height: Math.max(alto, ALTO[ancho]) });
  await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, { fullPage: true, horas });
}

/** Con la hoja abierta, la ventana del tamaño del aparato (la hoja va fija: su alto se mide contra él). */
async function fotoDeHoja(page: Page, ancho: number, nombre: string, titulo = 'Ya lo revisé', horas = false) {
  await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
  await expect(page.getByRole('dialog', { name: titulo })).toBeVisible();
  await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, { horas });
}

const ESTADOS = [
  ['porrevisar', 'vista=porrevisar'],
  ['revisado', 'vista=revisado'],
  ['una', 'vista=una&tipo=sinent'],
  ['vacia', 'vista=vacia'],
  ['sin-permiso', 'vista=porrevisar&perm=sin'],
  ['listo', 'vista=porrevisar&tipo=sinent&paso=listo'],
] as const;

test('«Por revisar» del muestrario, con la escena del dibujo', async ({ page }, info) => {
  for (const ancho of [...muestrarioDe(info), ...orillasDe(info)]) {
    for (const [nombre, q] of ESTADOS.filter(([n]) => muestrarioDe(info).includes(ancho) || PRINCIPALES.has(n))) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, `/panel/muestrario/por-revisar?${q}`);
      await expect(page.getByRole('heading', { level: 1, name: 'Por revisar' })).toBeVisible();
      if (nombre === 'porrevisar') {
        await expect(page.getByRole('radio', { name: 'Por revisar · 5' })).toBeChecked();
        await expect(page.locator('article')).toHaveCount(5);
      }
      if (nombre === 'sin-permiso') await expect(page.getByRole('button', { name: 'Ya lo revisé' })).toHaveCount(0);
      await foto(page, ancho, `por-revisar-${nombre}`);
    }
  }
});

const PASOS_CELULAR = ['abre', 'escrita', 'larga', 'guardando', 'error', 'choque'] as const;

/** Las doce de `p16fr`: todas juntas y cada familia (el control `cuales` del dibujo). */
const FRASES = [
  ['frases', 'todas', 12],
  ['frases-cuadra', 'cuadra', 4],
  ['frases-error', 'error', 2],
  ['frases-banco', 'banco', 4],
  ['frases-otros', 'otros', 2],
] as const;

test('las doce frases nuevas del muestrario, junto a `p16fr`', async ({ page }, info) => {
  for (const ancho of muestrarioDe(info)) {
    for (const [nombre, cuales, n] of FRASES) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, `/panel/muestrario/por-revisar?vista=frases&cuales=${cuales}`);
      await expect(page.getByRole('radio', { name: `Por revisar · ${n}` })).toBeChecked();
      await expect(page.locator('article')).toHaveCount(n);
      await foto(page, ancho, `por-revisar-${nombre}`);
    }
  }
});

test('la hoja «Ya lo revisé»: en celular sus pasos; en tableta y computadora, ventana al centro', async ({ page }, info) => {
  const anchos = info.project.name === 'telefono' ? [390, 768] : info.project.name === 'computadora' ? [1280] : [];
  for (const ancho of anchos) {
    // En celular todos los pasos (los cuatro altos de DIBUJO-q §3); en tableta y computadora, como abre, no cabe y el error.
    for (const paso of ancho === 390 ? PASOS_CELULAR : (['abre', 'larga', 'error'] as const)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, `/panel/muestrario/por-revisar?vista=porrevisar&tipo=sinent&paso=${paso}`);
      await fotoDeHoja(page, ancho, `por-revisar-hoja-${paso}`);
    }
  }
});

// Las de «Ya se devolvió» llevan las horas de la escena («Ayer, 7:42 PM», «Hoy, 8:20 AM»), como el dibujo: la del muestrario es
// una hora fija y salen iguales en todas las corridas. Las demás se quedan en «12:00 PM», como ya están en la Red.
/** «Ya se devolvió», la página: nombre de la foto, sus controles (los de `p16dv`), cuántas tarjetas y el aviso de arriba. */
const DEVUELTO = [
  ['cerrada', 'lista=dos', 2, null],
  ['cerrada-una', 'lista=una', 1, null],
  ['cerrada-antes-parte', 'lista=dos&antes=parte', 2, null],
  ['cerrada-aviso', 'lista=aviso', 1, null],
  ['cerrada-varias', 'lista=varias', 5, null],
  ['cerrada-perm-sin', 'lista=dos&perm=sin', 2, null],
  ['hechas', 'lista=hechas', 2, null],
  ['ido', 'paso=ido', 0, null],
  ['listo', 'paso=listo', 0, 'Listo. La devolución ya está anotada.'],
  ['parcial', 'paso=parcial', 2, 'Listo. La devolución ya está anotada. Sobran $1,100.'],
] as const;

test('«Ya se devolvió»: las tarjetas, junto a `p16dv`', async ({ page }, info) => {
  for (const ancho of [...muestrarioDe(info), ...orillasDe(info)]) {
    for (const [nombre, q, n, aviso] of DEVUELTO.filter(([x]) => muestrarioDe(info).includes(ancho) || x === 'cerrada-una' || x === 'cerrada-antes-parte')) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, `/panel/muestrario/por-revisar?vista=devuelto&${q}`);
      await expect(page.getByRole('heading', { level: 1, name: 'Por revisar' })).toBeVisible();
      await expect(page.locator('article')).toHaveCount(n);
      // «Ver la venta», solo en las que tienen recibo: Regina y Karla. La compra de Mariana se cerró sin entregarse: no tiene.
      await expect(page.getByRole('link', { name: 'Ver la venta' })).toHaveCount(nombre === 'cerrada-varias' ? 2 : 0);
      if (nombre === 'cerrada-perm-sin') await expect(page.getByRole('button', { name: 'Ya se devolvió' })).toHaveCount(0);
      if (aviso) await expect(page.getByText(aviso, { exact: true })).toBeVisible();
      await foto(page, ancho, `por-revisar-devuelto-${nombre}`, true);
    }
  }
});

/** Los pasos con hoja de `p16dv`: a 390 y 1280, todos; en tableta, la pregunta, el error más largo y «Entendido». */
const PASOS_DEVUELTO = ['abre', 'guardando', 'sindev', 'proceso', 'nocontesta', 'nocuadra', 'sinred', 'otra', 'revise'] as const;
const DEVUELTO_TABLETA: readonly string[] = ['abre', 'nocuadra', 'otra'];

test('«Ya se devolvió»: la hoja en cada paso, junto a `p16dv`', async ({ page }, info) => {
  const titulo = '¿Ya se devolvió en Conekta?';
  for (const ancho of muestrarioDe(info)) {
    for (const paso of PASOS_DEVUELTO.filter((p) => ancho !== 768 || DEVUELTO_TABLETA.includes(p))) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, `/panel/muestrario/por-revisar?vista=devuelto&lista=dos&paso=${paso}`);
      // Detrás de la hoja, las dos tarjetas del dibujo; si otra persona ya la revisó, ninguna.
      await expect(page.locator('article')).toHaveCount(paso === 'otra' ? 0 : 2);
      await fotoDeHoja(page, ancho, `por-revisar-devuelto-${paso}`, paso === 'revise' ? undefined : titulo, true);
    }
    // Desde la tarjeta del aviso (`cual=b`): el mismo renglón, con su hora.
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, '/panel/muestrario/por-revisar?vista=devuelto&lista=dos&paso=abre&cual=b');
    await fotoDeHoja(page, ancho, 'por-revisar-devuelto-abre-cual-b', titulo, true);
  }
});

test('la página de verdad a todos los anchos (con lo que haya en la base; fuera de la Red)', async ({ page }, info) => {
  test.skip(!process.env.CAPTURAS_POR_REVISAR_PAGINA, 'Solo a mano, con CAPTURAS_POR_REVISAR_PAGINA=1: sale con lo que haya en la base');
  for (const ancho of paginaDe(info)) {
    for (const [nombre, q] of [
      ['pagina', ''],
      ['pagina-revisado', '?ver=revisado'],
    ] as const) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, `/panel/por-revisar${q}`);
      await expect(page.getByRole('heading', { level: 1, name: 'Por revisar' })).toBeVisible();
      await foto(page, ancho, `por-revisar-${nombre}`);
    }
  }
});

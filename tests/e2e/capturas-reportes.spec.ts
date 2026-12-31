import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija } from './capturas-comun';
import { DUENA, nadaCortado, visit } from './helpers';

// Reportes (T4 a T7 de sus pantallas), para ponerlo junto al dibujo «Las ruedas» y su vuelta chica. El muestrario
// (src/app/panel/muestrario/reportes) arma cada estado con los números y el día del dibujo, y con el mismo nombre, así que no
// pide datos sembrados. Solo con CAPTURAS=1. Quedan en fidelidad/panel/<ancho>/reportes-<estado>.png (no va a git; CAP_SALIDA
// cambia la carpeta). Otro estado: su nombre en la lista de su parte; si abre una hoja, también en `CON_HOJA`; si sale al tocar algo, en `AL_TOCAR`.
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
test.setTimeout(600_000);
test.use({ storageState: DUENA });

const SALIDA = process.env.CAP_SALIDA ?? 'fidelidad/panel';

const PARTES: Record<string, string[]> = {
  portada: [
    'portada', 'portada-nuevo', 'portada-mayo', 'portada-solo-clases', 'portada-solo-alumnas', 'portada-mal-clases', 'portada-mal-alumnas', 'portada-mal-paquetes', 'carga-portada', 'mal-portada',
    'p1-portada', 'p2-cero', 'p2-sin', 'p2-ant', 'p5-portada', 'p8', 'p8-cero',
    'todo', 'todo-prep', 'todo-error', 'todo-tope', 'todo-permiso', 'todo-sin', 'como',
  ],
  clases: [
    'per', 'per-fechas', 'per-fechas-ok', 'per-largo', 'per-sem', 'per-feb', 'per-ene', 'per-fec',
    'clases', 'clases-otra', 'clases-grande', 'coach-abierta', 'faltas-abierta', 'vac-clases', 'vac-canceladas', 'solo-clases', 'clases-nuevo', 'carga-clases', 'mal-clases',
    'p1-clases', 'p1-canceladas', 'p3', 'p4-dos', 'p4-tres', 'p5-lista', 'p5-meses', 'p5-otro', 'p5-dic', 'p5-mes', 'p5-cruza', 'p5-ene1',
    'p6-mes', 'p6-sem', 'p6-hoja', 'p6-fec', 'p7-sem', 'p7-lista', 'p7-fut',
    's-toca', 's-espera', 's-fechas', 's-tarda', 's-lento', 's-falla',
    'baja', 'baja-prep', 'baja-listo', 'baja-error', 'baja-tope', 'como-clases',
  ],
  alumnas: ['alumnas', 'alumnas-nv', 'alumnas-nv-abierta', 'alumnas-vp', 'alumnas-nadie', 'p5-alumnas', 'p5-alumnas-nv', 'carga-alumnas', 'mal-alumnas'],
  paquetes: ['paq-feb', 'paq-ene', 'paq-mes', 'paq-mar', 'paq-lista', 'paq-vac', 'p5-paq', 'p6-paq', 'paq-nadie', 's-paq'],
};
/** Las que abren una hoja (en computadora, la lista bajo su botón), con su título. */
const CON_HOJA: Record<string, string> = {
  per: '¿Qué periodo quieres ver?', 'p5-lista': '¿Qué periodo quieres ver?', 'p5-otro': '¿Qué periodo quieres ver?', 'p5-ene1': '¿Qué periodo quieres ver?', 'p7-lista': '¿Qué periodo quieres ver?',
  'per-fechas': 'Otras fechas', 'per-fechas-ok': 'Otras fechas', 'per-largo': 'Otras fechas', 'p6-hoja': 'Otras fechas',
  'p5-meses': 'Otro mes',
  's-toca': '¿Qué periodo quieres ver?', 's-lento': '¿Qué periodo quieres ver?', 's-fechas': 'Otras fechas',
  todo: 'Bajar todo', 'todo-prep': 'Bajar todo', 'todo-error': 'Bajar todo', 'todo-tope': 'Bajar todo', 'todo-permiso': 'Bajar todo', 'todo-sin': 'Bajar todo',
};
/** Los que traen el aviso de arriba. */
const CON_AVISO = ['baja-listo', 'baja-error', 'baja-tope'];
/** Los que salen al tocar algo en otro estado. */
const AL_TOCAR: Record<string, { en: string; boton: string }> = { 'faltas-abierta': { en: 'per-feb', boton: 'Ver las 7' }, 'alumnas-nv-abierta': { en: 'alumnas-nv', boton: 'Ver las 12' }, 'paq-lista': { en: 'paq-feb', boton: 'Ver las 9' } };
/** Los que más aprietan, en los demás anchos: que nada se corte, encime ni salga. */
const APRETADOS = ['portada', 'portada-nuevo', 'portada-solo-alumnas', 'portada-mal-paquetes', 'p5-portada', 'p2-sin', 'carga-portada', 'clases', 'coach-abierta', 'clases-grande', 'p5-cruza', 'p3', 'p5-lista', 'per-fechas-ok', 'p5-meses', 'alumnas', 'alumnas-nv', 'alumnas-nadie', 'p5-alumnas', 'paq-lista', 'paq-mar', 'p5-paq', 'paq-vac', 'vac-canceladas', 'p1-canceladas', 's-toca', 's-espera', 's-paq', 's-fechas', 's-tarda', 's-lento', 's-falla', 'baja', 'baja-prep', 'baja-tope', 'como-clases', 'todo', 'todo-prep', 'todo-error', 'todo-tope', 'todo-permiso'];
type Tamano = [ancho: number, alto: number];
const DEL_DIBUJO = (info: TestInfo): Tamano => (info.project.name === 'telefono' ? [390, 844] : [1280, 800]);
const LOS_DEMAS: Record<string, Tamano[]> = { telefono: [[390, 667], [600, 960], [768, 1024], [1023, 768]], computadora: [[1024, 768], [1440, 900], [1920, 1080]] };

async function foto(page: Page, [ancho, alto]: Tamano, parte: string, estado: string) {
  await page.setViewportSize({ width: ancho, height: alto });
  const tocar = AL_TOCAR[estado];
  await visit(page, `/panel/muestrario/reportes?parte=${parte}&estado=${tocar?.en ?? estado}`);
  await expect(page.locator('main h1')).toBeVisible();
  if (tocar) await page.getByRole('button', { name: tocar.boton }).click();
  const titulo = CON_HOJA[estado];
  // En computadora, la lista se llama «Periodo» (el botón ya dice qué es).
  if (titulo) await expect(page.getByRole('dialog', { name: ancho >= 1024 && titulo.startsWith('¿') ? 'Periodo' : titulo })).toBeVisible();
  if (CON_AVISO.includes(estado)) await expect(page.locator('[data-sonner-toast][data-mounted="true"]')).toBeVisible();
  if (estado.startsWith('todo') && estado !== 'todo-sin') await expect(page.getByRole('dialog').getByText('Las últimas veces')).toBeVisible();
  // Con hoja, la ventana del aparato: su alto se mide contra él. Sin ella, tan alta como la página.
  const entera = !titulo || ancho >= 1024;
  if (entera) await page.setViewportSize({ width: ancho, height: Math.max(alto, await page.evaluate(() => document.documentElement.scrollHeight)) });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${estado} a ${ancho}: se sale a lo ancho`).toBeLessThanOrEqual(0);
  // Los huesos de la portada llevan dentro la tarjeta de verdad, invisible, para medir lo mismo: su «Ver alumnas» baja 12 px a propósito.
  if (!titulo && estado !== 'carga-portada') await nadaCortado(page.locator('main'), 'section > div, section li > *, header, h1, h2, p');
  await fotoFija(page, `${SALIDA}/${ancho === 390 && alto === 667 ? '390x667' : ancho}/reportes-${estado}.png`, { fullPage: entera });
}

for (const [parte, estados] of Object.entries(PARTES)) {
  test(`Reportes, ${parte}: cada estado del dibujo`, async ({ page }, info) => {
    for (const estado of estados) await foto(page, DEL_DIBUJO(info), parte, estado);
  });
  // Una prueba por ancho: juntos, Clases pasaba de los 10 minutos con la máquina ocupada.
  for (const [proyecto, tamanos] of Object.entries(LOS_DEMAS))
    for (const tamano of tamanos)
      test(`Reportes, ${parte}: a ${tamano.join(' × ')}`, async ({ page }, info) => {
        test.skip(info.project.name !== proyecto, 'Ese ancho es del otro proyecto.');
        for (const estado of estados.filter((e) => APRETADOS.includes(e))) await foto(page, tamano, parte, estado);
      });
}

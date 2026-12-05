import { readFileSync } from 'node:fs';
import { expect, type Locator, type Page } from '@playwright/test';

export { ready, revisarAccesibilidad, visit } from './helpers';

/** La sesión de Sofía, que guarda alumna.setup.ts. */
export const ALUMNA = 'tests/e2e/.auth/alumna.json';
/** El puerto del servidor de pruebas: 3100, o el que dé E2E_PORT (cada sesión con navegador usa el suyo; ver README). */
export const PUERTO = process.env.E2E_PORT ?? '3100';
/** El panel, por su dirección (el baseURL de estos proyectos es la de la alumna). */
export const PANEL_URL = `http://localhost:${PUERTO}`;
/** El código fijo del servidor de pruebas (ALUMNA_CODIGO_FIJO en playwright.config.ts). */
export const CODIGO = '482917';
export const SOFIA = 'sofia@prueba.mx';
export const CARLA = 'carla@prueba.mx';

/** ¿Esta prueba corre al ancho de computadora (1024 px o más)? */
export const esComputadora = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;

/** Un correo distinto por proyecto: las dos corridas (celular y computadora) comparten la base. */
export const correoDe = (page: Page, nombre: string) => `${nombre}-${esComputadora(page) ? 'compu' : 'cel'}@prueba.mx`;

/** En Entrar: escribe el correo y pide el código. */
export async function pedirCodigo(page: Page, correo: string) {
  await page.getByLabel('Tu correo').fill(correo);
  await page.getByRole('button', { name: 'Enviarme un código' }).click();
  await expect(page.getByRole('heading', { name: 'Escribe tu código.' })).toBeVisible();
}

/** En «Escribe tu código»: al sexto número, entra sola. */
export async function escribirCodigo(page: Page, codigo = CODIGO) {
  await page.getByLabel('Tu código de 6 números').fill(codigo);
}

/** Pide algo con el fetch del navegador (Node no resuelve reservas.localhost en Windows). Antes hay que estar en una página. */
export async function pedir(page: Page, path: string) {
  return page.evaluate(async (url) => {
    const response = await fetch(url);
    return { status: response.status, type: response.headers.get('content-type') ?? '', text: await response.text() };
  }, path);
}

/** El código de respuesta al abrir una dirección. */
export async function codigoDe(page: Page, url: string) {
  const response = await page.goto(url);
  return response?.status();
}

/** Las sesiones de las alumnas del 2c. Las guarda reservar.alumna.setup.ts. */
export const NUEVA_CEL = 'tests/e2e/.auth/nueva-cel.json';
export const NUEVA_COMPU = 'tests/e2e/.auth/nueva-compu.json';
export const SIN_CLASES_CEL = 'tests/e2e/.auth/sinclases-cel.json';
export const SIN_CLASES_COMPU = 'tests/e2e/.auth/sinclases-compu.json';
export const NUNCA = 'tests/e2e/.auth/nunca.json';
/** Solo computadora: su paquete venció con clases sin usar. */
export const VENCIDA_COMPU = 'tests/e2e/.auth/vencida-compu.json';
/** Las del 2e-espera: Elena, en la lista de espera; Olga, con sus lugares liberados. Una por ancho. */
export const ESPERA_CEL = 'tests/e2e/.auth/espera-cel.json';
export const ESPERA_COMPU = 'tests/e2e/.auth/espera-compu.json';
export const OFERTA_CEL = 'tests/e2e/.auth/oferta-cel.json';
export const OFERTA_COMPU = 'tests/e2e/.auth/oferta-compu.json';
export const CORREOS_2C: Record<string, string> = {
  [NUEVA_CEL]: 'primera-cel@prueba.mx',
  [NUEVA_COMPU]: 'primera-compu@prueba.mx',
  [SIN_CLASES_CEL]: 'sinclases-cel@prueba.mx',
  [SIN_CLASES_COMPU]: 'sinclases-compu@prueba.mx',
  [NUNCA]: 'nunca@prueba.mx',
  [VENCIDA_COMPU]: 'vencida-compu@prueba.mx',
  [ESPERA_CEL]: 'espera-cel@prueba.mx',
  [ESPERA_COMPU]: 'espera-compu@prueba.mx',
  [OFERTA_CEL]: 'oferta-cel@prueba.mx',
  [OFERTA_COMPU]: 'oferta-compu@prueba.mx',
};

/** Los dos proyectos de la alumna, con la sesión que le toca a cada ancho. */
export const ANCHOS = [
  ['alumna-telefono', 'cel'],
  ['alumna-computadora', 'compu'],
] as const;

/**
 * En el horario con cuenta: pasa a «Ver el día», elige el día `dia` de la tira (0 es hoy) y abre la primera
 * clase que se puede reservar. Devuelve la dirección de Elegir lugar.
 */
export async function abrirUnaClase(page: Page, dia = 1) {
  const porDia = page.getByRole('button', { name: 'Ver el día' }).filter({ visible: true });
  if ((await porDia.getAttribute('aria-pressed')) !== 'true') await porDia.click();
  await page.getByRole('group', { name: 'Días' }).getByRole('button').nth(dia).click();
  // En computadora el menú también tiene un «Reservar»: solo las clases de la página.
  await page.getByRole('main').getByRole('link', { name: /Reservar$/ }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/clase\/[0-9a-f-]{36}/);
  return page.url();
}

/**
 * I10: dónde quedó el aviso de «Listo». `top` es su borde de arriba ya quieto; `centro` y `panel`, el centro del aviso
 * y el del panel (`main`, sin el menú). En computadora, centrado: `centro` y `panel` iguales (±1) y `top` 6.
 */
export async function lugarDelAviso(page: Page): Promise<{ lado: string | null; top: number; centro: number; panel: number }> {
  const aviso = page.locator('[data-aviso]');
  await expect(aviso).toBeVisible();
  // Se mide quieto: la animación lo mueve 16 px al salir.
  await aviso.evaluate((a) => Promise.all(a.getAnimations().map((x) => x.finished)));
  return aviso.evaluate((a) => {
    const c = a.getBoundingClientRect();
    const m = document.querySelector('main')!.getBoundingClientRect();
    return { lado: a.getAttribute('data-aviso'), top: Math.round(c.top), centro: Math.round(c.left + c.width / 2), panel: Math.round(m.left + m.width / 2) };
  });
}

/**
 * H15: el aire entre el aviso de un botón que falló y los botones de junto (como `mide-errores.cjs` del diseño).
 * `arriba`: del botón de antes al aviso; `abajo`: del aviso al botón de después. null si junto no hay botón.
 */
export async function aireDelError(error: Locator): Promise<{ arriba: number | null; abajo: number | null }> {
  return error.evaluate((e) => {
    const caja = (x: Element) => x.getBoundingClientRect();
    const esBoton = (x: Element | null): x is Element => !!x && x.matches('button, a') && caja(x).height > 0;
    const c = caja(e);
    const antes = e.previousElementSibling;
    const despues = e.nextElementSibling;
    return {
      arriba: esBoton(antes) ? Math.round(c.top - caja(antes).bottom) : null,
      abajo: esBoton(despues) ? Math.round(caja(despues).top - c.bottom) : null,
    };
  });
}

/**
 * I15: el aire, en px, del borde de abajo de `arriba` al borde de arriba de `abajo`. Para lo que no es un botón junto
 * al error: el renglón de la casilla del permiso, o del error al botón que queda fuera de su grupo.
 */
export async function aireEntre(arriba: Locator, abajo: Locator): Promise<number> {
  const a = await arriba.boundingBox();
  const b = await abajo.boundingBox();
  if (!a || !b) throw new Error('aireEntre: uno de los dos no se ve');
  return Math.round(b.y - (a.y + a.height));
}

/** Las alumnas del 2d (scripts/e2e-prepare.ts, tareas 12 y 17). Su sesión la guarda mis-clases.alumna.setup.ts. */
export const auth2d = (nombre: string) => `tests/e2e/.auth/2d-${nombre}.json`;
/** Una por ancho (`<nombre>-cel` y `<nombre>-compu`). */
const POR_ANCHO_2D = ['misclases', 'cambia', 'ocupa', 'cambiasigue', 'meta-seguir', 'meta-cerrar', 'meta-escape', 'meta-camino', 'congela'];
/** Una sola, para los dos anchos. */
const UNA_2D: string[] = [
  'cambiafuera',
  'camino',
  'meta-afuera-compu',
  'congela-pausa',
  'congela-revision',
  'congela-aceptada',
  'congela-nosepudo',
  'congela-usada',
  'congela-fila',
  'congela-vence',
  'congela-dos',
];
export const CORREOS_2D: Record<string, string> = Object.fromEntries([
  ...POR_ANCHO_2D.flatMap((n) => ['cel', 'compu'].map((a) => [auth2d(`${n}-${a}`), `${n}-${a}@prueba.mx`])),
  ...UNA_2D.map((n) => [auth2d(n), `${n}@prueba.mx`]),
]);

/** Las reservas de sus próximas clases, por las ligas de Mis clases (`?clase=` o `?cancelar=`). */
export async function reservasDe(page: Page) {
  await page.goto('/mis-clases');
  const hrefs = await page.locator('a[href*="clase="], a[href*="cancelar="]').evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''));
  const ids = hrefs.map((h) => {
    const q = new URL(h, 'http://x').searchParams;
    return q.get('cancelar') ?? q.get('clase');
  });
  return new Set(ids.filter((id): id is string => !!id));
}

/** Lo que dejó scripts/e2e-prepare.ts para las pruebas de la tarea 17 (`datos2d.tarea17` de tests/e2e/fixtures/datos-2d.json). */
export type Datos17 = {
  /** Por ancho: su reserva (del paquete que vence en 2 días) y una clase de cuando ya corre el de la fila. */
  sigue: Record<'cel' | 'compu', { reserva: string; clase: string }>;
  /** Por ancho: el reformer que otra alumna ocupa en la última clase a tiempo de `misclases-<ancho>`. */
  tuClase: Record<'cel' | 'compu', { ocupado: string }>;
  /** El paquete en fila de `congela-fila`. */
  fila: string;
  /** Un paquete de otra alumna. */
  ajeno: string;
  /** `congela-vence`: el día después de su vencimiento, en palabras, y el aviso al tocarlo. */
  vence: { despues: string; aviso: string };
};
/** Se lee al correr (lo escribe el servidor al arrancar), no al cargar el archivo. */
export const datos17 = (): Datos17 => JSON.parse(readFileSync('tests/e2e/fixtures/datos-2d.json', 'utf8')).tarea17;
/** `cambiar` es la reserva de Olga (en `anotada`) y `llenaDia` el día de `llena`: no son clases. */
export type CasoEspera = 'llena' | 'anotada' | 'tiempo' | 'libre' | 'oferta' | 'noLoQuiero' | 'cambiar' | 'llenaDia';
/** Las clases que preparó `scripts/e2e-prepare.ts` para cada ancho del 2e-espera (tests/e2e/.auth/espera.json). */
export const casos = (ancho: 'cel' | 'compu') => (JSON.parse(readFileSync('tests/e2e/.auth/espera.json', 'utf8')) as Record<'cel' | 'compu', Record<CasoEspera, string>>)[ancho];

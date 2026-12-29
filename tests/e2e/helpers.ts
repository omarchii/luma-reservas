import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';
import type { DatosDelInicio } from '../../scripts/e2e-inicio';
import { ruedaQuieta } from './capturas-comun';

export const DUENA = 'tests/e2e/.auth/duena.json';
export const COACH = 'tests/e2e/.auth/coach.json';
/** Cuenta propia de cuenta.spec.ts: cambia su contraseña y cierra sus sesiones. */
export const CUENTA = 'tests/e2e/.auth/cuenta.json';
/**
 * Recepción (plantilla `recepcion`): la usan Clases, el Inicio, Políticas e Ícono. La crea scripts/e2e-prepare.ts cuando hay
 * datos de Clases, del Inicio (scripts/e2e-inicio.ts) o con CAPTURAS_AJUSTES.
 */
export const RECEPCION = 'tests/e2e/.auth/recepcion.json';
/** La coach de Clases (ficha de Angelia). La crea scripts/e2e-prepare.ts. */
export const COACH_CLASES = 'tests/e2e/.auth/coach-clases.json';
/** «Horario»: horario.editar sin alumnas.ver. Solo con CAPTURAS_AJUSTES=1 y CAPTURAS_SACAR=1 (scripts/e2e-datos-sacar.ts). */
export const HORARIO = 'tests/e2e/.auth/horario.json';
/** La del Inicio (scripts/e2e-inicio.ts): una coach con datos propios (COACH se queda con sus dos avisos). */
export const COACH_INICIO = 'tests/e2e/.auth/coach-inicio.json';
/** Con CAPTURAS solo (pnpm red) no están ni sus cuentas ni sus datos; con CAPTURAS_INICIO, sí (como en e2e-prepare.ts). */
export const INICIO_DATOS = !process.env.CAPTURAS || !!process.env.CAPTURAS_INICIO;
/** Lo que dejó sembrado: las clases (id, día y hora) y las alumnas. Se lee al correr, no al cargar el archivo. */
export const datosDelInicio = (): DatosDelInicio => JSON.parse(readFileSync('tests/e2e/fixtures/inicio.json', 'utf8'));
/**
 * Recepción sin «Devolver una clase» ni «La nota» (lo apartado de Alumnas: el círculo perdido que no se toca y la nota que no
 * se escribe). La crea scripts/e2e-prepare.ts con los datos de Alumnas.
 */
export const SOLO_MIRA = 'tests/e2e/.auth/solo-mira.json';
/** Las crea scripts/e2e-prepare.ts. */
export const VERTICAL = 'tests/e2e/fixtures/foto-vertical.jpg';
export const HORIZONTAL = 'tests/e2e/fixtures/foto-horizontal.jpg';
/** La forma de HORIZONTAL y VERTICAL, y el lado largo de la versión chica de una foto de la página (va entera). */
export const ANCHA = 4 / 3;
export const ALTA = 3 / 4;
export const CHICA = 1280;
/** Una foto guardada en el disco de pruebas (versión chica). */
export const PHOTO_SRC = /^\/fotos\/[0-9a-f-]{36}-sm\.webp$/;

/**
 * Elige la foto en el selector, la mueve un poco en el recortador y la sube. El recortador sale en una hoja «Acomodar la
 * foto» o, en la columna de Galería (computadora), en la misma pantalla: se busca por su grupo, que es el mismo.
 */
export async function uploadPhoto(scope: Page | Locator, file: string) {
  await scope.locator('input[type=file]').setInputFiles(file);
  const page = 'goto' in scope ? scope : scope.page();
  const panel = page.getByRole('group', { name: /^Acomodar la foto/ });
  await expect(panel).toBeVisible();
  await panel.getByLabel('Acercar la foto').fill('1.5');
  await panel.getByRole('button', { name: 'Mover abajo' }).click();
  await page.getByRole('button', { name: 'Usar así' }).click();
}

/** Espera a que React tome la página (lo marca HydrationMarker en el panel). Antes, lo escrito se pierde. */
export async function ready(page: Page) {
  await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
}

/** Abre una pantalla del panel lista para usarse. */
export async function visit(page: Page, path: string) {
  // En las capturas (la red), la rueda de «…ando» no gira: sale siempre en el mismo cuadro (capturas-comun.ts).
  if (process.env.CAPTURAS) await ruedaQuieta(page);
  await page.goto(path);
  await ready(page);
}

/** El Inicio ya con lo del día (o su error): mientras lee, el saludo también está, sobre «Cargando tu día…». */
export async function inicioListo(page: Page) {
  await expect(page.getByRole('heading', { level: 1, name: /^Buen(os días|as tardes|as noches), / })).toBeVisible();
  await expect(page.getByText('Cargando tu día…')).toHaveCount(0);
}

/**
 * Espera a que la pantalla ya no esté en su «Cargando» con forma (`Forma`, `loading.tsx`). `ready` no basta ahí: la marca vive
 * en el armazón, que llega con los huesos puestos. Va aparte porque hay pruebas que miran justo el «Cargando».
 */
export async function sinHuesos(page: Page) {
  await expect(page.locator('main [data-hueso]')).toHaveCount(0);
}

/** Recarga la pantalla y espera a que esté lista. */
export async function reload(page: Page) {
  await page.reload();
  await ready(page);
}

/** Un deslizamiento de izquierda a derecha desde la orilla, con eventos de toque (Playwright no trae «deslizar»). */
export async function deslizarParaRegresar(page: Page) {
  await page.evaluate(async () => {
    const blanco = document.elementFromPoint(6, 300) ?? document.body;
    const toque = (x: number) => new Touch({ identifier: 1, target: blanco, clientX: x, clientY: 300 });
    const evento = (tipo: string, init: TouchEventInit) => blanco.dispatchEvent(new TouchEvent(tipo, { bubbles: true, cancelable: true, ...init }));
    const inicio = toque(6);
    evento('touchstart', { touches: [inicio], targetTouches: [inicio], changedTouches: [inicio] });
    const fin = toque(140);
    evento('touchmove', { touches: [fin], targetTouches: [fin], changedTouches: [fin] });
    evento('touchend', { touches: [], targetTouches: [], changedTouches: [fin] });
    // El gesto espera 120 ms antes de regresar.
    await new Promise((r) => setTimeout(r, 400));
  });
}

/** Medidas reales (en píxeles) de una foto servida por el panel. */
async function naturalSize(page: Page, url: string) {
  return page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    return { width: img.naturalWidth, height: img.naturalHeight };
  }, url);
}

/**
 * Revisa la forma de la versión chica (la que muestra el panel) y de la grande: proporción `aspect`
 * (ancho / alto, ±1 px), la chica con su lado largo de `smallSide` px y la grande más grande, hasta 2048 px.
 * Las fotos de prueba son lo bastante grandes para que el recorte pase de 960 px.
 */
export async function expectPhotoShape(page: Page, smallUrl: string | null, aspect: number, smallSide = 960) {
  expect(smallUrl).toMatch(PHOTO_SRC);
  const small = await naturalSize(page, smallUrl!);
  const large = await naturalSize(page, smallUrl!.replace(/-sm\.webp$/, '-lg.webp'));
  for (const v of [small, large]) expect(Math.abs(v.width - v.height * aspect), JSON.stringify(v)).toBeLessThanOrEqual(1);
  expect(Math.max(small.width, small.height)).toBe(smallSide);
  expect(Math.max(large.width, large.height)).toBeGreaterThan(smallSide);
  expect(Math.max(large.width, large.height)).toBeLessThanOrEqual(2560);
}

/** Selectores, o una función que los da (y marca lo que haga falta) en cada intento, ya con las entradas terminadas. */
export type SinContraste = string[] | ((page: Page) => Promise<string[]>);

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];

/**
 * Revisa con axe la pantalla tal como está (WCAG 2.2 AA). La usan accesibilidad.spec.ts y la historia de las solicitudes.
 * Con `include` (un selector CSS) revisa solo esa pieza. `sinContraste`: selectores que quedan fuera solo de la prueba de
 * contraste (lo atenuado a propósito; el motivo va donde se pasa); el resto de las reglas sí los revisa.
 */
export async function revisarAccesibilidad(page: Page, include?: string, sinContraste: SinContraste = []) {
  // Se revisa la pantalla ya quieta: a media entrada (fundidos) los colores aún no son los finales.
  await page.evaluate(async () => {
    // Las que se repiten sin fin (cargas, latidos) no terminan nunca: solo se esperan las de entrada. Las que van con el
    // desplazamiento (los paquetes del horario sin cuenta, `view(inline)`) tampoco: no van con el reloj de la página.
    const finite = document.getAnimations().filter((a) => a.timeline === document.timeline && a.effect?.getComputedTiming().iterations !== Infinity);
    await Promise.all(finite.map((a) => a.finished.catch(() => undefined)));
    // Solo las fotos ya pedidas: una diferida fuera de la vista no se decodifica hasta que se ve.
    const images = [...document.images].filter((img) => img.loading !== 'lazy' || img.complete);
    await Promise.all(images.map((img) => img.decode().catch(() => undefined)));
  });
  // Con la máquina cargada puede empezar otra entrada después: se vuelve a mirar. Un problema de verdad sigue ahí.
  await expect(async () => {
    const pasada = (axe: AxeBuilder) => (include ? axe.include(include) : axe).analyze();
    let violaciones;
    const excluidos = typeof sinContraste === 'function' ? await sinContraste(page) : sinContraste;
    if (excluidos.length === 0) {
      violaciones = (await pasada(new AxeBuilder({ page }).withTags(AXE_TAGS))).violations;
    } else {
      // Dos pasadas: todo menos contraste sobre la pantalla entera, y contraste sin lo atenuado.
      const resto = await pasada(new AxeBuilder({ page }).withTags(AXE_TAGS).disableRules(['color-contrast']));
      const contraste = new AxeBuilder({ page }).withRules(['color-contrast']);
      for (const s of excluidos) contraste.exclude(s);
      violaciones = [...resto.violations, ...(await pasada(contraste)).violations];
    }
    expect(violaciones.map((v) => `${v.id}: ${v.nodes.length} (${v.nodes.map((n) => n.target.join(' ') + ' ' + JSON.stringify(n.any[0]?.data ?? '')).join(' | ')})`)).toEqual([]);
  }).toPass({ timeout: 15_000 });
}

/** Espera a que termine lo que entra (`Entra`, una tarjeta tras otra): hasta entonces cada pieza está unos píxeles abajo de su lugar. */
export async function yaEntro(page: Page) {
  // Las que se repiten sin fin (cargas, latidos) no terminan nunca.
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations === 1).map((a) => a.finished.catch(() => undefined))));
}

/** Nada se sale de su pieza ni de `zona` (el día, la clase), ninguna palabra queda cortada y, dentro de una pieza, nada se encima. */
export async function nadaCortado(zona: Locator, piezas = 'a, button, p, h1, h2') {
  const fallas = await zona.evaluate((raiz, cuales) => {
    const malas: string[] = [];
    const seVe = (el: Element) => el.getBoundingClientRect().width > 1 && el.getBoundingClientRect().height > 1;
    const dentro = (a: DOMRect, b: DOMRect) => a.left >= b.left - 0.6 && a.right <= b.right + 0.6;
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth) malas.push('la página se desliza a lo ancho');
    const todo = raiz.getBoundingClientRect();
    for (const caja of [...raiz.querySelectorAll(cuales)].filter(seVe)) {
      const quien = caja.getAttribute('aria-label') ?? caja.textContent?.slice(0, 30);
      const limite = caja.getBoundingClientRect();
      if (!dentro(limite, todo)) malas.push(`«${quien}» se sale de su zona`);
      // Lo que trae letra propia, foto o figura.
      const piezas = [...caja.querySelectorAll('*')].filter((el) => seVe(el) && (el.matches('img, [role="img"]') || [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue?.trim())));
      for (const el of piezas) {
        const r = el.getBoundingClientRect();
        const nombre = el.textContent?.trim().slice(0, 24) || el.tagName;
        if (!dentro(r, limite) || r.top < limite.top - 0.6 || r.bottom > limite.bottom + 0.6) malas.push(`«${quien}»: se sale «${nombre}»`);
        if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible') malas.push(`«${quien}»: cortado «${nombre}»`);
      }
      for (const [i, a] of piezas.entries())
        for (const b of piezas.slice(i + 1)) {
          if (a.contains(b) || b.contains(a)) continue;
          const [x, y] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
          if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 0.6 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 0.6)
            malas.push(`«${quien}»: se enciman «${a.textContent?.trim().slice(0, 24)}» y «${b.textContent?.trim().slice(0, 24)}»`);
        }
    }
    return malas;
  }, piezas);
  expect(fallas).toEqual([]);
}

/** Lo fijo de los datos de Clases (plan de Hoy y Clases, B2, paso 12): quiénes son y cómo se llaman. */
export const CLASES_E2E = {
  gerencia: 'Ximena',
  recepcion: { nombre: 'Recepción Prueba', correo: 'recepcion@prueba.mx' },
  coach: { nombre: 'Coach Clases', correo: 'coach-clases@prueba.mx', ficha: 'Angelia' },
  /** La coach sin cuenta de todo lo que las pruebas cancelan, mueven o cierran. */
  otraCoach: 'Andrea Silva Tappan',
  alumnas: {
    llego: 'Clara Clases', sinMarcar: 'Diana Clases', otra: 'Elsa Clases', conSalud: 'Fany Clases',
    tardeRegresa: 'Ana Clases', tardeDescuenta: 'Pía Clases', ilimitado: 'Ilse Clases', enEspera: 'Lola Clases',
    aTiempo: 'Bety Clases', conLugar: 'Gina Clases', paraReservar: 'Rosa Clases', sinClases: 'Nadia Clases',
    pasadoFalto: 'Norma Clases', cancelar: ['Hilda Clases', 'Iris Clases'], cerrar: 'Juana Clases',
    listaCerrada: 'Tania Clases', terminada: 'Vera Clases', porCorregir: 'Zulma Clases',
    /** Las que quedan reservadas en `reservarGasta` (B9). */
    gastan: { computadora: 'Wendy', telefono: 'Wanda', corte: ['Yola', 'Yuri', 'Abril'], ganado: ['Zoe', 'Zaira'] },
  },
  /** Lo que dice la clase de `lista` en su nota del equipo. */
  nota: 'Clara llega 10 minutos antes.',
  salud: 'Rodilla derecha',
  /** La salud de hace más de `saludDiasAtras` días: en `pasado.ocho` (`DatosClases.pasado.saludPasada`). */
  saludPasada: { alumna: 'Laura Clases', lesion: 'Hombro izquierdo' },
  /** La ficha de instructora sin cuenta (oculta en la página) a la que se cambia una clase (B11). */
  coachNueva: 'Yuridia',
} as const;

/** Los totales de una semana pasada, contados en la base al preparar (B6). */
type TotalesSemana = { clases: number; reservas: number; llegaron: number; faltas: number };

type ClaseE2E = { id: string; dia: string; hora: string; etiqueta: string };
type DiaE2E = { dia: string; nombre: string };
/** Lo que cambia con la hora a la que se prepara la base: `tests/e2e/fixtures/clases.json`. */
export type DatosClases = {
  hoy: string; lunes: string; vistaHasta: string; armadoHasta: string;
  lista: ClaseE2E;
  /** De hoy y ya terminada, de Angelia, con Vera y Zulma: las dos llegaron. */
  terminada: ClaseE2E;
  tarde: ClaseE2E & { reservas: Record<'ana' | 'pia' | 'ilse' | 'rocio' | 'sara', string>; alumnas: Record<'ana' | 'pia' | 'ilse' | 'rocio' | 'sara', string> };
  aTiempo: ClaseE2E & { reserva: string; alumna: string };
  pasado: DiaE2E & {
    lunes: string; ocho: ClaseE2E; nueve: ClaseE2E;
    /** De `addDays(lunes, -7)` a `addDays(lunes, -1)`; `coach`, las de la ficha de Angelia. */
    semana: { todas: TotalesSemana; coach: TotalesSemana };
    /** La clase de Angelia donde Laura trae salud (`CLASES_E2E.saludPasada`). */
    saludPasada: { dia: string; clase: string };
  };
  coachSinClases: DiaE2E; visto: DiaE2E; abrirYa: DiaE2E; sinAbrir: DiaE2E; conPista: DiaE2E;
  agregar: DiaE2E & { hora: string; etiqueta: string };
  /** `comparte`: algún día de `abrirYa`, `agregar`, `sinAbrir` o de la pista (`anteriorPista`, `conPista`) cae en esta semana
   * (regla 10). Hoy ninguna prueba lo lee: la de la semana ya corre aparte y al final (`semana-abrir`, playwright.config.ts). */
  /** `seQuedan`: los días de esa semana con reservas o lista de espera; «Deshacer» los deja abiertos. */
  semanaAbrir: { lunes: string; comparte: boolean; seQuedan: string[] };
  /** Dos clases de un día que ya ven, para lo que debe entrar a la clase (en un día sin abrir, tocarla abre «Abrir esta clase»). */
  entra: DiaE2E & { libre: ClaseE2E; otra: ClaseE2E };
  reservar: DiaE2E & { libre: ClaseE2E; llena: ClaseE2E };
  /** Un sábado solo para lo que sí se reserva (B9): sus cuatro clases empiezan vacías. `primera`, una por tamaño. */
  reservarGasta: DiaE2E & { primera: Record<'computadora' | 'telefono', ClaseE2E>; ganado: ClaseE2E; corte: ClaseE2E };
  cambios: DiaE2E & { cancelar: ClaseE2E; mover: ClaseE2E & { a: string }; coach: ClaseE2E };
  cerrar: DiaE2E & { clases: Record<'08:00' | '09:00' | '18:00' | '19:00', ClaseE2E> };
  cerradoTarde: DiaE2E & { vacia: ClaseE2E; cancelada: ClaseE2E };
  cerradoTodo: DiaE2E;
  sinClases: DiaE2E & { descansa: DiaE2E | null };
  /** 8:00 AM de Angelia después de lo armado, con Tania: su lista aún no abre. */
  listaCerrada: ClaseE2E;
  alumnas: { rosa: string; nadia: string; teresa: string; alma: string; ilda: string };
};

/** Los datos de Clases de esta base (se leen al usarse: el archivo lo escribe la preparación). */
export function datosClases(): DatosClases {
  return JSON.parse(readFileSync('tests/e2e/fixtures/clases.json', 'utf8')) as DatosClases;
}

/** La dirección de Clases, como la arma el Inicio (`hrefDelDia`, `hrefDeClase`); las pruebas no importan de `src`. */
export const enClases = (d: { dia?: string; clase?: string; semana?: string }) =>
  d.semana ? `/panel/clases?vista=semana&semana=${d.semana}` : `/panel/clases?dia=${d.dia}${d.clase ? `&clase=${d.clase}` : ''}`;

/** Lo fijo de los datos de Alumnas (plan de Alumnas, tarea 5, paso 12): las siete de la lista, con los nombres del dibujo. */
export const ALUMNAS_E2E = {
  /** Nadie las cambia; con `q = busqueda` la lista trae solo a ellas (correo @listaprueba.mx). */
  lista: {
    busqueda: 'listaprueba',
    soloMuestra: 'Tania Aguilar', sinClases: 'Natalia Burgos', vencenPronto: 'Daniela Uc', sinVenir: 'Lorena Zapata',
    enPausa: 'Paola Rivero', nueva: 'Paula Méndez', sinSena: 'Valeria Chan',
  },
} as const;

type FiltroE2E = 'todas' | 'sin_clases' | 'vencen_pronto' | 'sin_venir' | 'no_han_vuelto' | 'solo_muestra' | 'en_pausa' | 'nuevas';
export type ClaveLista = 'soloMuestra' | 'sinClases' | 'vencenPronto' | 'sinVenir' | 'enPausa' | 'nueva' | 'sinSena';
type ClaseA = { id: string; dia: string; hora: string; etiqueta: string };
/** `nombre`: el que busca la prueba de su tarea (regla 7 del paso 12 de la tarea 5). */
type Alumna = { id: string; nombre: string };
/** Las de las hojas de la 10 a la 12: `nombre` es solo el nombre («Listo. A Renata…»). */
type DeLaHoja = { studentId: string; nombre: string };
/** Las de la 4 (`name` y `lastName`). No es `ParaVender` de la tarea 1 (`src/lib/equipo/para-vender.ts`): otro nombre para no confundirlas. */
type AlumnaAVender = { id: string; name: string; lastName: string };
/** Lo que cambia con la hora a la que se prepara la base: `tests/e2e/fixtures/alumnas.json`. Quién es cada una: la tabla del paso 12. */
export type DatosDeAlumnas = {
  hoy: string;
  /** La 6. `cuentas`: con `q = ALUMNAS_E2E.lista.busqueda`, del servidor al preparar. `venceEn` y `sinVenir`: los días de sus señas. */
  lista: { ids: Record<ClaveLista, string>; cuentas: Record<FiltroE2E, number>; venceEn: number; sinVenir: number };
  /** La 4. */
  vender: Record<'una' | 'dos' | 'cortesia' | 'precio' | 'doble' | 'carrera' | 'recepcion' | 'capturas' | 'muestraTomada' | 'muestraOtraCuenta', AlumnaAVender>;
  /** La 9: el nombre de la cuenta que ya tomó la muestra y su celular a 10 dígitos. */
  celularConMuestra: { nombre: string; celular: string };
  /** La 7 (`nombre`: nombre y apellido). */
  ficha: { completa: Alumna & { fila: string }; ilimitado: Alumna; sinNada: Alumna; dieciseis: Alumna; dosEnFila: Alumna; soloPorEmpezar: Alumna };
  /** La 8 (`nombre`: solo el nombre). */
  secciones: {
    historial: Alumna;
    vacia: { id: string };
    faltanDatos: Alumna;
    datos: Alumna & { apellido: string; celular: string; correo: string; cumple: string; cuidar: string; llamarA: string };
    conNota: Alumna & { correo: string; nota: string };
    nota: Alumna & { correo: string; claseId: string };
  };
  /** La 9 y la 13 (`nombre`: nombre y apellido). */
  conClases: Alumna & { email: string };
  /** La 13 y la 14: nadie le vende. */
  sinClases: Alumna;
  /** La 10. */
  devolver: DeLaHoja & { bookingId: string; quedan: number };
  devolverVencido: DeLaHoja & { bookingId: string };
  devolverVencidoGerencia: DeLaHoja & { bookingId: string };
  /** Los casos de dinero 11 a 16 (solo sus capturas): el paquete que vence hoy (12), el que cambia con la hoja abierta (16) y la venta con otra forma (15). */
  dinero: {
    venceHoy: DeLaHoja & { bookingId: string };
    /** El 16, una por proyecto: la que pierde una clase desde otra hoja (`cambio`, celular; `cambioPc`) y a la que solo le cambian la fecha. */
    cambio: DeLaHoja & { packageId: string; quedan: number };
    cambioPc: DeLaHoja & { packageId: string; quedan: number };
    soloFecha: DeLaHoja & { packageId: string; quedan: number };
    soloFechaPc: DeLaHoja & { packageId: string; quedan: number };
    /** El 15 en efectivo (celular y computadora) y con las otras formas, una alumna por forma y por proyecto. */
    otraForma: AlumnaAVender;
    otraFormaPc: AlumnaAVender;
    otrasFormas: Record<'dos' | 'tres' | 'cortesia' | 'tarjeta' | 'transferencia', { tel: AlumnaAVender; pc: AlumnaAVender }>;
    /** El 11 en «Llegó sin reserva»: su paquete empieza mañana. */
    noSirveHoy: { id: string; nombre: string };
  };
  /** Lo apartado, grupo E: la cancelada tarde de Renata y la falta de Elena de un paquete que no usa ya (vencido, sin fecha). */
  devolverTarde: DeLaHoja & { bookingId: string };
  devolverOtroPaquete: DeLaHoja & { bookingId: string };
  devuelta: { studentId: string; bookingId: string };
  /** La 11. */
  ajustar: DeLaHoja & { packageId: string; quedan: number; claseReservada: string };
  ilimitado: DeLaHoja & { packageId: string };
  /** La 12. */
  cambiar: DeLaHoja & { bookingId: string; lugar: number; otraHora: string };
  cambiarLlena: { studentId: string; bookingId: string; otraHora: string };
  cambiarPronto: { studentId: string; bookingId: string };
  /** La 15, dentro de Clases (`nombre`: nombre y apellido). */
  entradas: {
    llego: ClaseA;
    /** Las de las muestras de la 13 y la 14 (`?clase=`): solo se miran, ninguna prueba las reserva. */
    muestraLlego: ClaseA;
    muestraReservar: ClaseA;
    sinClases: Alumna;
    conClases: Alumna;
    ganaLugar: Alumna;
    venderYReservar: Alumna & { clase: ClaseA };
    deUnaClase: Alumna & { bookingId: string; clase: ClaseA; otraHora: string };
    /** La de unas 3 horas (llena, lugar 2): a menos de 6 horas no sale «Cambiarla»; la 15 le cancela y le vuelve a reservar. */
    porEmpezar: Alumna & { clase: ClaseA };
  };
};

/** Los datos de Alumnas de esta base (se leen al usarse: el archivo lo escribe la preparación). */
export function datosAlumnas(): DatosDeAlumnas {
  return JSON.parse(readFileSync('tests/e2e/fixtures/alumnas.json', 'utf8')) as DatosDeAlumnas;
}

/** La dirección de Alumnas como la arma `hrefAlumnas` (filtro, q, alumna); las pruebas no importan de `src`. */
export function enAlumnas(d: { filtro?: string; q?: string; alumna?: string } = {}): string {
  const p = [d.filtro && `filtro=${d.filtro}`, d.q && `q=${encodeURIComponent(d.q)}`, d.alumna && `alumna=${d.alumna}`].filter(Boolean);
  return p.length > 0 ? `/panel/alumnas?${p.join('&')}` : '/panel/alumnas';
}

/**
 * El Inicio de un puesto sin clases ni alumnas (plan de Ajustes, E1): Sofi, de «Redes» (y Lola, con su ficha, solo para sus capturas). Las crea
 * scripts/e2e-inicio-puesto.ts en las pruebas de siempre y con CAPTURAS_INICIO_PUESTO=1 (no con la red sola, ni con
 * CAPTURAS_PERMISOS o CAPTURAS_AJUSTES).
 */
export const REDES = 'tests/e2e/.auth/redes.json';
export const INICIO_PUESTO_DATOS =
  (!process.env.CAPTURAS || !!process.env.CAPTURAS_INICIO_PUESTO) && !process.env.CAPTURAS_PERMISOS && !process.env.CAPTURAS_AJUSTES;
/** Lola, de «Redes» con su ficha y «perfil.proponer» («Mi perfil» de verdad): solo con CAPTURAS_INICIO_PUESTO=1. */
export const PERFIL_PUESTO = 'tests/e2e/.auth/perfil-puesto.json';

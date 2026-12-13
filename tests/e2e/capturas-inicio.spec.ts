import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { CLAVE_CAMPANA } from '../../src/lib/panel/campanita';
import { MENU_COOKIE } from '../../src/lib/panel/menu-cookie';
import { fotoFija } from './capturas-comun';
import { COACH_INICIO, DUENA, RECEPCION, datosDelInicio, inicioListo, visit } from './helpers';

// Las capturas del Inicio del panel con sus datos (scripts/e2e-inicio.ts), para ponerlas junto al dibujo (bloque 4, p1 y
// p2). Solo con CAPTURAS=1 y CAPTURAS_INICIO=1 a la vez: en la red (pnpm red, CAPTURAS=1) esos datos no están y aquí no
// corre nada. Quedan en fidelidad/inicio/<ancho>/<quién>-<qué>.png (no va a git). Cada pieza suma sus estados en su describe.
test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_INICIO, 'Solo con CAPTURAS=1 y CAPTURAS_INICIO=1');
// El servidor de desarrollo compila cada pantalla la primera vez que se abre.
test.setTimeout(240_000);
// Sin sus datos sembrados, las fotos saldrían vacías: que lo diga aquí (`datosDelInicio` falla si no están).
test.beforeAll(() => void datosDelInicio());

const ALTO = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 } as const;
type Ancho = keyof typeof ALTO;
const QUIENES = [
  ['ger', DUENA],
  ['rec', RECEPCION],
  ['coach', COACH_INICIO],
] as const;

/** Los anchos que le tocan a este proyecto: el teléfono, 390; la computadora, los tres de escritorio. */
const anchosDe = (info: TestInfo): Ancho[] => (info.project.name === 'telefono' ? [390] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);

/**
 * La página entera, con la ventana tan alta como ella: lo que entra suave (`.rise`) y queda todo bajo la ventana sale sin
 * pintar en una foto entera, aunque su entrada ya terminó (en uso real se ve al bajar). Así tampoco lo tapa la barra de abajo.
 */
async function foto(page: Page, ancho: Ancho, nombre: string) {
  const alto = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: ancho, height: Math.max(alto, ALTO[ancho]) });
  await fotoFija(page, `fidelidad/inicio/${ancho}/${nombre}.png`, { fullPage: true });
}

/** El Inicio ya leído, con la campanita quieta (se mece la primera vez de la sesión). */
async function abrirInicio(page: Page) {
  await page.addInitScript((clave) => sessionStorage.setItem(clave, '1'), CLAVE_CAMPANA);
  await visit(page, '/panel');
  await inicioListo(page);
}

/** Una foto por ancho de la pantalla que deja lista `abrir`. */
async function recorrer(page: Page, info: TestInfo, nombre: string, abrir: () => Promise<void>) {
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await abrir();
    await foto(page, ancho, nombre);
  }
}

test.describe('La foto y el saludo', () => {
  for (const [quien, sesion] of QUIENES) {
    test.describe(quien, () => {
      test.use({ storageState: sesion });
      test('un día normal', async ({ page }, info) => {
        await recorrer(page, info, `${quien}-normal`, () => abrirInicio(page));
      });
      test('un día normal a 768', async ({ page }, info) => {
        test.skip(info.project.name !== 'telefono', 'Solo teléfono');
        await page.setViewportSize({ width: 768, height: ALTO[768] });
        await abrirInicio(page);
        await foto(page, 768, `${quien}-normal`);
      });
      test('a 1024 con la letra «Más grande»', async ({ page }, info) => {
        test.skip(info.project.name !== 'computadora', 'Solo computadora');
        await page.setViewportSize({ width: 1024, height: ALTO[1024] });
        await abrirInicio(page);
        await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
        await foto(page, 1024, `${quien}-normal-letra`);
      });
    });
  }

  test.describe('cargando y sin poder cargar', () => {
    test.use({ storageState: DUENA });
    // `seccion`, `clases` y `te-esperan`: una sección que no cargó («Esta parte no cargó.»; «Las clases de hoy» con «Ver la
    // semana» junto al título en computadora). En el teléfono, también a 768 (la tableta, al centro).
    for (const estado of ['carga', 'error', 'seccion', 'clases', 'te-esperan'] as const) {
      test(estado, async ({ page }, info) => {
        const abrir = () => visit(page, `/panel/muestrario/inicio?estado=${estado}`);
        await recorrer(page, info, `ger-${estado}`, abrir);
        if (info.project.name !== 'telefono') return;
        await page.setViewportSize({ width: 768, height: ALTO[768] });
        await abrir();
        await foto(page, 768, `ger-${estado}`);
      });
    }
  });
});

test.describe('Te esperan', () => {
  // Con cosas pendientes salen en «un día normal», arriba. Aquí, al día, y los círculos de cada quien con todas sus pantallas.
  for (const [quien, sesion] of QUIENES) {
    test.describe(quien, () => {
      test.use({ storageState: sesion });
      test('al día', async ({ page }, info) => {
        await recorrer(page, info, `${quien}-aldia`, () => visit(page, '/panel/muestrario/inicio?estado=aldia'));
        if (info.project.name !== 'telefono') return;
        await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
        await foto(page, 390, `${quien}-aldia-letra`);
      });
    });
  }

  test.describe('lo que no está en la semilla', () => {
    test.use({ storageState: DUENA });
    test('con cambios sin publicar', async ({ page }, info) => {
      test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
      /** Cambia el teléfono del estudio y devuelve el que estaba. */
      const telefono = async (nuevo: string) => {
        await visit(page, '/panel/estudio');
        await page.getByRole('button', { name: 'Cambiar contacto' }).click();
        const hoja = page.getByRole('dialog', { name: 'Contacto' });
        const antes = await hoja.getByLabel('Teléfono').inputValue();
        await hoja.getByLabel('Teléfono').fill(nuevo);
        await hoja.getByRole('button', { name: 'Guardar' }).click();
        await expect(hoja).toBeHidden();
        return antes;
      };
      const antes = await telefono(`+52 998 ${String(Date.now()).slice(-7)}`);
      try {
        await recorrer(page, info, 'ger-publicar', () => abrirInicio(page));
      } finally {
        await telefono(antes); // Sin esto, «al día» saldría con un cambio sin publicar.
      }
    });
  });

  // La última publicación falló (elección 1 del bloque 9), con tres cambios pendientes y sin ninguno: tarjetas de muestra.
  // Sin ninguno, la falla no se enseña (decisión del usuario en el J3): salen solo las tres tarjetas de muestra.
  test.describe('la publicación que falló', () => {
    test.use({ storageState: DUENA });
    for (const estado of ['publicar-fallo', 'publicar-fallo-sin'] as const) {
      test(estado, async ({ page, baseURL }, info) => {
        const abrir = async () => {
          await visit(page, `/panel/muestrario/inicio?estado=${estado}`);
          const seccion = page.getByRole('region', { name: /^Te esperan/ });
          const fallo = seccion.getByText('La última vez no se pudo publicar');
          if (estado === 'publicar-fallo') return void (await expect(fallo.first()).toBeAttached());
          await expect(seccion.locator('[data-tarjeta]')).toHaveCount(3);
          await expect(fallo).toHaveCount(0);
        };
        if (info.project.name === 'telefono') {
          // A 390, una foto por cada tramo de la tira, hasta el final (con la falla, la tarjeta de publicar es la última).
          await page.setViewportSize({ width: 390, height: ALTO[390] });
          await abrir();
          const tira = page.getByRole('region', { name: /^Te esperan/ }).getByRole('list');
          const tramos = await tira.evaluate((ul) => Math.ceil((ul.scrollWidth - ul.clientWidth) / ul.clientWidth));
          for (let i = 0; i <= tramos; i++) {
            await tira.evaluate((ul, i) => ul.scrollTo({ left: Math.min(i * ul.clientWidth, ul.scrollWidth - ul.clientWidth), behavior: 'instant' }), i);
            await foto(page, 390, `ger-${estado}${i ? `-${i + 1}` : ''}`);
          }
          await page.setViewportSize({ width: 768, height: ALTO[768] });
          await abrir();
          await foto(page, 768, `ger-${estado}`);
          return;
        }
        if (info.project.name !== 'computadora') return;
        // A 1024 con el menú abierto: así nace, y se fija por si la sesión guardada trajera otra preferencia.
        await page.context().addCookies([{ name: MENU_COOKIE, value: 'abierto', url: baseURL! }]);
        for (const ancho of [1024, 1280] as const) {
          await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
          await abrir();
          await foto(page, ancho, `ger-${estado}`);
        }
      });
    }
  });

  test.describe('«Ya lo vi» sin red', () => {
    test.use({ storageState: COACH_INICIO });
    test('el error en la tarjeta', async ({ page }, info) => {
      await page.route('**/panel', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()));
      // En el teléfono va corto (bloque 9, js:120); en computadora, el de siempre.
      const dice = info.project.name === 'telefono' ? 'No se guardó' : 'Revisa tu internet';
      await recorrer(page, info, 'coach-error', async () => {
        await abrirInicio(page);
        await page.getByRole('button', { name: /^Ya lo vi/ }).click();
        await expect(page.getByRole('alert').filter({ hasText: dice })).toBeVisible();
      });
    });
  });
});

test.describe('Hacer algo', () => {});

test.describe('Para celebrar hoy', () => {
  // Con su semilla sale en «un día normal», arriba. Aquí: las cuatro del dibujo, una sola y muchas (nombres largos, repetidos y fotos).
  for (const [quien, sesion] of [QUIENES[0], QUIENES[2]]) {
    test.describe(quien, () => {
      test.use({ storageState: sesion });
      for (const estado of ['celebrar', 'celebrar-una', 'celebrar-muchas'] as const) {
        test(estado, async ({ page }, info) => {
          if (!anchosDe(info).length) return;
          await recorrer(page, info, `${quien}-${estado}`, () => visit(page, `/panel/muestrario/inicio?estado=${estado}`));
          const ancho = info.project.name === 'telefono' ? 390 : 1024;
          await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
          await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
          await foto(page, ancho, `${quien}-${estado}-letra`);
        });
      }
    });
  }
});

test.describe('Las clases de hoy', () => {
  // Con las de la semilla salen en «un día normal», arriba. Aquí, a la hora del dibujo y en lo que depende de la hora.
  test.use({ storageState: DUENA });
  // Lo cerrado (2B, ELECCIONES-P9): `manana` (A), `tarde` (B), `cerrado` (C), `desde` (D) y `canceladas` (E), a la hora del dibujo;
  // la mañana en la noche y la tarde en la tarde, con «Ya terminaron las clases de hoy.» en celular. Los que faltaban (2026-12-12):
  // `solatarde` (F), `turnos` y `turnos2-pm` (H, queda la de las 8:00 o la de las 6:00 PM).
  for (const que of ['normal', 'terminadas', 'sin-lista', 'vacio', 'cancelada', 'manana', 'manana-noche', 'tarde', 'tarde-pm', 'cerrado', 'desde', 'canceladas', 'largo', 'solatarde', 'turnos', 'turnos2-pm']) {
    test(que, async ({ page }, info) => {
      const abrir = () => visit(page, `/panel/muestrario/inicio?estado=hoy&que=${que.replace(/-(pm|noche)$/, '&hora=$1')}`);
      await recorrer(page, info, `clases-${que}`, abrir);
      await conLetraGrande(page, info, `clases-${que}`, abrir);
    });
  }
});

test.describe('La semana de la coach', () => {
  test.use({ storageState: COACH_INICIO });
  for (const que of ['normal', 'terminadas', 'sin-lista', 'vacio', 'cancelada', 'manana', 'tarde', 'cerrado', 'desde', 'canceladas', 'largo', 'turnos2-pm']) {
    test(que, async ({ page }, info) => {
      const abrir = () => visit(page, `/panel/muestrario/inicio?estado=hoy&quien=coach&que=${que.replace(/-(pm|noche)$/, '&hora=$1')}`);
      await recorrer(page, info, `coach-clases-${que}`, abrir);
      await conLetraGrande(page, info, `coach-clases-${que}`, abrir);
    });
  }
  // La coach de la tarde (Mary Tere), en los estados que faltaban del 2B: F (`tarde`), G (`desde`) y H (`turnos`, `turnos2-pm`).
  for (const que of ['tarde', 'desde', 'turnos', 'turnos2-pm']) {
    test(`de la tarde, ${que}`, async ({ page }, info) => {
      const abrir = () => visit(page, `/panel/muestrario/inicio?estado=hoy&quien=coach&coach=tarde&que=${que.replace(/-(pm|noche)$/, '&hora=$1')}`);
      await recorrer(page, info, `coach-tarde-clases-${que}`, abrir);
      await conLetraGrande(page, info, `coach-tarde-clases-${que}`, abrir);
    });
  }
});

/** La misma pantalla con la letra «Más grande», en el ancho más angosto de este proyecto. */
async function conLetraGrande(page: Page, info: TestInfo, nombre: string, abrir: () => Promise<void>) {
  const [ancho] = anchosDe(info);
  if (!ancho) return;
  await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
  await abrir();
  await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
  await foto(page, ancho, `${nombre}-letra`);
}

test.describe('Para seguimiento', () => {});

test.describe('Cómo va el estudio', () => {
  // «Para seguimiento», los números y «Lo último» con datos armados: 3, 2, 1 y ningún grupo, cifras grandes y un día sin clases.
  test.use({ storageState: DUENA });
  for (const estado of ['numeros', 'sin-seguimiento'] as const) {
    test(estado, async ({ page }, info) => {
      await recorrer(page, info, `ger-${estado}`, () => visit(page, `/panel/muestrario/inicio?estado=${estado}`));
    });
  }
  test('a 1024 con la letra «Más grande»', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Solo computadora');
    await page.setViewportSize({ width: 1024, height: ALTO[1024] });
    await visit(page, '/panel/muestrario/inicio?estado=numeros');
    await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
    await foto(page, 1024, 'ger-numeros-letra');
  });
  test('a 768, los tres números en un renglón', async ({ page }, info) => {
    test.skip(info.project.name !== 'telefono', 'Solo teléfono');
    await page.setViewportSize({ width: 768, height: ALTO[768] });
    await visit(page, '/panel/muestrario/inicio?estado=numeros');
    await foto(page, 768, 'ger-numeros');
  });
});

test.describe('Lo último', () => {});

test.describe('Las hojas del Inicio', () => {
  // Contestar una pausa (bloque 1, p15 y p16; bloque 4, p21 y p22) y «no se ha enterado». Nada se guarda: al contestar, la
  // respuesta del servidor se detiene o se corta.
  test.describe('Las de «Te esperan»', () => {
    test.use({ storageState: DUENA });
    const hoja = (page: Page) => page.getByRole('dialog');
    const LISTO = /^(Aceptar la pausa|Ya se enteró|No se puede)$/;
    /** Corta lo que se le manda al servidor o lo detiene hasta `soltar`, que también lo corta: nunca llega, así no se gasta nada. */
    const red = async (page: Page, que: 'cortar' | 'detener') => {
      let soltar = () => {};
      const suelta = new Promise<void>((ok) => (soltar = ok));
      await page.route('**/panel', async (r) => {
        if (r.request().method() !== 'POST') return r.continue();
        if (que === 'detener') await suelta;
        await r.abort();
      });
      return async () => {
        soltar();
        await page.unrouteAll({ behavior: 'wait' });
      };
    };
    /**
     * La hoja abierta, en cada ancho (en el teléfono también a 768, la tableta), y a 390 y 1024 también con la letra «Más grande».
     * Sin la página entera: va fija a la ventana.
     */
    const fotos = async (page: Page, info: TestInfo, nombre: string, abrir: () => Promise<void | (() => Promise<void>)>) => {
      for (const ancho of info.project.name === 'telefono' ? ([390, 768] as const) : anchosDe(info)) {
        for (const letra of ancho === 1024 || ancho === 390 ? [false, true] : [false]) {
          await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
          const terminar = await abrir();
          if (letra) await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
          await fotoFija(page, `fidelidad/inicio/${ancho}/hoja-${nombre}${letra ? '-letra' : ''}.png`);
          await terminar?.();
        }
      }
    };

    for (const [quien, nombre, guardar] of [['Mariana', 'pausa', 'Aceptar la pausa'], ['Natalia', 'aviso', 'Ya se enteró']] as const) {
      const tocar = (page: Page) => page.locator('[data-tarjeta]').filter({ hasText: quien }).getByRole('button').click();
      const lista = async (page: Page) => {
        await abrirInicio(page);
        await tocar(page);
        await expect(hoja(page).getByRole('button', { name: guardar })).toBeEnabled();
      };
      test(`${nombre}: normal`, async ({ page }, info) => {
        await fotos(page, info, nombre, () => lista(page));
      });
      test(`${nombre}: cargando`, async ({ page }, info) => {
        await fotos(page, info, `${nombre}-carga`, async () => {
          await abrirInicio(page);
          const terminar = await red(page, 'detener');
          await tocar(page);
          await expect(hoja(page).getByText('Cargando…')).toBeAttached();
          return terminar;
        });
      });
      test(`${nombre}: sin poder leer`, async ({ page }, info) => {
        await fotos(page, info, `${nombre}-sin-leer`, async () => {
          await abrirInicio(page);
          const terminar = await red(page, 'cortar');
          await tocar(page);
          await expect(hoja(page).getByRole('alert')).toBeVisible();
          return terminar;
        });
      });
      test(`${nombre}: guardando`, async ({ page }, info) => {
        await fotos(page, info, `${nombre}-guardando`, async () => {
          await lista(page);
          const terminar = await red(page, 'detener');
          await hoja(page).getByRole('button', { name: guardar }).click();
          await expect(hoja(page).locator('[aria-busy="true"]')).toBeVisible();
          return terminar;
        });
      });
      test(`${nombre}: sin poder guardar`, async ({ page }, info) => {
        await fotos(page, info, `${nombre}-error`, async () => {
          await lista(page);
          const terminar = await red(page, 'cortar');
          await hoja(page).getByRole('button', { name: guardar }).click();
          await expect(hoja(page).getByRole('alert')).toBeVisible();
          return terminar;
        });
      });
    }

    const caso = async (page: Page, c: string) => {
      await visit(page, '/panel/muestrario/inicio?estado=hojas-armadas');
      await page.getByRole('button', { name: c, exact: true }).click();
      await expect(hoja(page).getByRole('button', { name: LISTO }).first()).toBeEnabled();
    };
    for (const [c, nombre] of [
      ['Dos clases regresan', 'pausa-dibujo'],
      ['Ya empezó', 'pausa-empezada'],
      ['Ya no se puede', 'pausa-no-se-puede'],
      ['Por enfermedad', 'pausa-enfermedad'],
      ['Por otro motivo', 'pausa-otro-motivo'],
      ['Todo muy largo', 'pausa-larga'],
      ['Se canceló la clase', 'aviso-cancelada'],
      ['Cambió la hora', 'aviso-hora'],
      ['Cambió la coach', 'aviso-coach'],
      ['Cambió su lugar', 'aviso-lugar'],
      ['Se canceló su reserva', 'aviso-reserva'],
      ['Sin celular', 'aviso-sin-celular'],
      ['Como el dibujo', 'aviso-dibujo'],
    ] as const) {
      test(nombre, async ({ page }, info) => {
        await fotos(page, info, nombre, () => caso(page, c));
      });
    }
    // Guardando, con la escena del dibujo: el muestrario no contesta nunca en estos dos casos.
    for (const [c, nombre, guardar] of [['La pausa guardando', 'pausa-dibujo-guardando', 'Aceptar la pausa'], ['El aviso guardando', 'aviso-dibujo-guardando', 'Ya se enteró']] as const) {
      test(nombre, async ({ page }, info) => {
        await fotos(page, info, nombre, async () => {
          await caso(page, c);
          await hoja(page).getByRole('button', { name: guardar }).click();
          await expect(hoja(page).locator('[aria-busy="true"]')).toBeVisible();
        });
      });
    }
    // La nota larga de ella, abierta con «Ver toda» (solo en celular sale la liga; en los demás anchos ya va entera).
    test('pausa-larga-toda', async ({ page }, info) => {
      await fotos(page, info, 'pausa-larga-toda', async () => {
        await caso(page, 'Todo muy largo');
        const ver = hoja(page).getByRole('button', { name: 'Ver toda' });
        if (await ver.count()) await ver.click();
      });
    });
    // «No se puede», en sus cuatro estados (bloque 9, js:248-255): vacía, escrita, que no cabe (310 de 280) y enviando.
    const NOTA = 'Esta vez no podemos congelarlo: tu paquete ya tuvo una pausa.';
    const LARGA = `${NOTA} Lo revisamos con Gerencia y esta vez no se puede porque ya la usaste en octubre, cuando saliste de viaje dos semanas. Si necesitas más días, escríbenos y vemos juntas qué otra opción hay para que no pierdas tus clases de diciembre ni las de enero.`;
    for (const [texto, nombre] of [['', 'no'], [NOTA, 'no-escrita'], [LARGA, 'no-larga'], [NOTA, 'no-enviando']] as const) {
      test(nombre, async ({ page }, info) => {
        await fotos(page, info, nombre, async () => {
          // Enviando, con la Mariana de la semilla: el muestrario contesta solo, sin servidor, y no se alcanza a ver.
          if (nombre === 'no-enviando') {
            await abrirInicio(page);
            await page.locator('[data-tarjeta]').filter({ hasText: 'Mariana' }).getByRole('button').click();
            await expect(hoja(page).getByRole('button', { name: 'No se puede' })).toBeEnabled();
          } else await caso(page, 'Dos clases regresan');
          await hoja(page).getByRole('button', { name: 'No se puede' }).click();
          if (texto) await hoja(page).getByRole('textbox').fill(texto);
          if (nombre !== 'no-enviando') return;
          const terminar = await red(page, 'detener');
          await hoja(page).getByRole('button', { name: 'Enviar la respuesta' }).click();
          await expect(hoja(page).getByRole('button', { name: 'Enviando…' })).toBeVisible();
          return terminar;
        });
      });
    }
  });

  /** Abre una hoja con `abrir` y la retrata en cada ancho (en el teléfono también a 768, la tableta), en una ventana como la del dibujo. */
  async function hoja(page: Page, info: TestInfo, nombre: string, abrir: () => Promise<void>) {
    for (const ancho of info.project.name === 'telefono' ? ([390, 768] as const) : anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await abrir();
      await expect(page.getByRole('dialog')).toBeVisible();
      await fotoFija(page, `fidelidad/inicio/${ancho}/${nombre}.png`);
    }
  }

  test.describe('Una alumna, para celebrar', () => {
    const CASOS = [
      ['primera', /^Regina/],
      ['meta', /, Su clase (10|25),/],
      ['cumple', /^Valentina/],
      ['nove', /^Gabriela/],
    ] as const;
    for (const [quien, sesion] of [QUIENES[0], QUIENES[2]]) {
      test.describe(quien, () => {
        test.use({ storageState: sesion });
        for (const [caso, alumna] of CASOS) {
          if (quien === 'coach' && caso === 'nove') continue; // La coach no ve a quien no viene.
          test(caso, async ({ page }, info) => {
            const tocar = () => page.getByRole('region', { name: /^Para celebrar hoy/ }).getByRole('button', { name: alumna }).click();
            // Con las pantallas que faltan (como el dibujo) y como sale hoy, sin sus botones.
            await hoja(page, info, `${quien}-celebra-${caso}`, async () => {
              await visit(page, '/panel/muestrario/inicio?estado=celebrar');
              await tocar();
            });
            await hoja(page, info, `${quien}-celebra-${caso}-hoy`, async () => {
              await abrirInicio(page);
              await tocar();
            });
          });
        }
      });
    }
    test.describe('dos señas a la vez, y su clase ya terminó', () => {
      test.use({ storageState: DUENA });
      for (const [caso, alumna] of [['cumple-primera', /^María/], ['cumple-meta', /^Sol/], ['terminada', /^Paz/]] as const) {
        test(caso, async ({ page }, info) => {
          await hoja(page, info, `ger-celebra-${caso}`, async () => {
            await visit(page, '/panel/muestrario/inicio?estado=celebrar-muchas');
            await page.getByRole('button', { name: alumna }).click();
          });
        });
      }
    });
    test.describe('lo que no cabe', () => {
      test.use({ storageState: DUENA });
      for (const [caso, alumna] of [['larga', /^Maximilianagabriela/], ['sin-celular', /^Itzel/]] as const) {
        test(caso, async ({ page }, info) => {
          await hoja(page, info, `ger-celebra-${caso}-letra`, async () => {
            await visit(page, '/panel/muestrario/inicio?estado=celebrar-muchas');
            await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
            await page.getByRole('button', { name: alumna }).click();
          });
        });
      }
    });
  });
});

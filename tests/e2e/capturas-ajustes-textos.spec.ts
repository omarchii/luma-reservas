import { expect, test, type Page, type Route, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, sinReloj } from './capturas-comun';
import { COACH, DUENA, visit } from './helpers';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_AJUSTES, 'Solo con CAPTURAS=1 y CAPTURAS_AJUSTES=1 (datos de Ajustes).');
test.setTimeout(900_000);

/*
 * Textos legales (C6), junto al dibujo del bloque 14, parte D (versión `1797213017-de82`, grupos D1 a D11). Cada foto va a
 * `fidelidad/b14-d/<estado>-<ancho>-app.png`; `1024c` es 1024 con el menú cerrado. No guarda nada de verdad: lo que se manda
 * se cambia en el camino (el texto vuelve al de antes y el tipo a «Solo corregí algo», y el servidor contesta «sin cambio»),
 * así las demás fotos y las alumnas no se enteran. La cuenta de alumnas de la hoja se cambia en el camino (38, como el
 * dibujo; 1; 0; llegando y sin llegar).
 */

const RUTA = '/panel/ajustes/textos';
const TER = `${RUTA}/terminos`;
const PRI = `${RUTA}/privacidad`;
const SAL = `${RUTA}/salud`;
const SALIDA = 'fidelidad/b14-d';
type Ancho = 390 | 600 | 768 | 1023 | 1024 | '1024c' | 1280 | 1440;
const TAM: Record<string, [number, number]> = { 390: [390, 844], 600: [600, 960], 768: [768, 1024], 1023: [1023, 768], 1024: [1024, 768], '1024c': [1024, 768], 1280: [1280, 800], 1440: [1440, 900] };
const CEL: Ancho[] = [390, 600, 768, 1023];
const PC: Ancho[] = [1024, '1024c', 1280, 1440];
const TODOS: Ancho[] = [...CEL, ...PC];
const BASICOS: Ancho[] = [390, 768, 1280];
const delProyecto = (info: TestInfo, anchos: Ancho[]) => anchos.filter((a) => (info.project.name === 'telefono' ? CEL : info.project.name === 'computadora' ? PC : []).includes(a));

async function menu(page: Page, cerrado: boolean) {
  const boton = page.getByRole('button', { name: cerrado ? 'Cerrar el menú' : 'Abrir el menú' });
  if (await boton.isVisible().catch(() => false)) {
    await boton.click();
    await page.waitForTimeout(400);
  }
}

/** Para cada ancho pedido: la página, lo que la abre, la foto (de la ventana, como el marco del dibujo) y lo que la deja como estaba. */
async function fotoCon(page: Page, info: TestInfo, anchos: Ancho[], ruta: string, nombre: string, abrir: (ancho: Ancho) => Promise<void> = async () => {}, despues?: () => Promise<void>) {
  for (const ancho of delProyecto(info, anchos)) {
    const [w, h] = TAM[ancho];
    await page.setViewportSize({ width: w, height: h });
    await visit(page, ruta);
    await menu(page, ancho === '1024c');
    await abrir(ancho);
    // El foco (el error, «Guardar mi texto») puede rodar la página: la foto va desde arriba, como el marco del dibujo.
    await page.evaluate(() => {
      for (const el of [document.scrollingElement, ...document.querySelectorAll('*')]) if (el && el.scrollTop > 0 && !el.closest('[role=dialog]')) el.scrollTop = 0;
      window.scrollTo(0, 0);
    });
    await sinReloj(page);
    await quieta(page);
    await page.mouse.move(1, 1);
    await fotoFija(page, `${SALIDA}/${nombre}-${ancho}-app.png`);
    if (despues) await despues();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    if (ancho === '1024c') {
      await visit(page, RUTA);
      await menu(page, false);
    }
  }
}

const caja = (page: Page) => page.getByRole('textbox', { name: 'Texto', exact: true });

/** Elige `buscar` (o, sin él, el final del primer renglón) y escribe `poner` encima. */
async function cambiar(page: Page, buscar: string | null, poner: string) {
  const c = caja(page);
  await c.focus();
  await c.evaluate(
    (el, [b]) => {
      const t = el.firstElementChild!.firstChild!;
      const r = document.createRange();
      if (t.nodeType !== Node.TEXT_NODE) r.setStart(el.firstElementChild!, 0);
      else {
        const d = (t as Text).data;
        const i = b ? d.indexOf(b) : d.length;
        r.setStart(t, i);
        r.setEnd(t, b ? i + b.length : i);
      }
      const s = window.getSelection()!;
      s.removeAllRanges();
      s.addRange(r);
    },
    [buscar],
  );
  await page.keyboard.type(poner);
  await expect(page.getByRole('button', { name: 'Guardar los cambios' })).toBeEnabled();
}

/** «6 horas» → «8 horas» en «Política de Cancelación», como el dibujo. */
const ochoHoras = (page: Page) => cambiar(page, '6', '8');

async function abrirHoja(page: Page, fondo: boolean) {
  await page.getByRole('button', { name: 'Guardar los cambios' }).click();
  const hoja = page.getByRole('dialog', { name: '¿Qué tanto cambió?' });
  await expect(hoja).toBeVisible();
  if (fondo) await hoja.getByRole('radio', { name: /Es un cambio de fondo/ }).click();
  return hoja;
}

/** La cuenta de alumnas de la hoja (la acción sin argumentos: `[]`): cambiada, detenida o cortada. */
async function cuenta(page: Page, como: number | 'llega' | 'falla') {
  let soltar: () => void = () => {};
  await page.route(/\/panel\/ajustes\/textos\//, async (route) => {
    const req = route.request();
    if (req.method() !== 'POST' || req.postData() !== '[]') return route.fallback();
    if (como === 'falla') return route.abort();
    if (como === 'llega') {
      await new Promise<void>((listo) => (soltar = listo));
      return route.abort().catch(() => {});
    }
    const r = await route.fetch();
    await route.fulfill({ response: r, body: (await r.text()).replace(/"alumnas":\d+/, `"alumnas":${como}`) });
  });
  return () => soltar();
}

/** Lo que se manda a guardar vuelve al texto de antes y a «Solo corregí algo»: el servidor contesta «sin cambio». */
function sinGuardar(cambios: [string, string][], marcaMala = false) {
  let primera = marcaMala;
  return async (route: Route) => {
    const req = route.request();
    const cuerpo = req.postData() ?? '';
    if (req.method() !== 'POST' || !cuerpo.includes('"documento"')) return route.fallback();
    let nuevo = cuerpo.replace('"tipo":"fondo"', '"tipo":"correccion"');
    for (const [de, a] of cambios) nuevo = nuevo.split(de).join(a);
    if (primera) {
      primera = false;
      nuevo = nuevo.replace(/"marca":"[^"]+"/, '"marca":"otra"');
    }
    await route.continue({ postData: nuevo });
  };
}

test.use({ storageState: DUENA });

test('D1 y D9: la lista, el cargando y el no cargó', async ({ page }, info) => {
  await fotoCon(page, info, TODOS, RUTA, 'lista');
  for (const [ruta, nombre] of [
    [RUTA, 'lista-carga'],
    [TER, 'carga'],
    [SAL, 'carga-salud'],
  ] as const) {
    for (const ancho of delProyecto(info, [390, 600, 768, 1024, 1280])) {
      const [w, h] = TAM[ancho];
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`${ruta}?lento=textos`, { waitUntil: 'commit' });
      await expect(page.getByRole('status').filter({ hasText: 'Cargando…' })).toHaveCount(1, { timeout: 15_000 });
      await page.waitForTimeout(600);
      await fotoFija(page, `${SALIDA}/${nombre}-${ancho}-app.png`);
      await expect(ruta === RUTA ? page.getByRole('link', { name: /Términos/ }) : ruta === TER ? page.getByRole('button', { name: /Introducción/ }) : caja(page)).toBeVisible({ timeout: 20_000 });
    }
  }
  await fotoCon(page, info, [390, 768, 1280], `${TER}?fallar=textos`, 'nocarga');
});

test('D2 y D4: el Aviso de privacidad y la Introducción', async ({ page }, info) => {
  await fotoCon(page, info, TODOS, PRI, 'pri-doc');
  await fotoCon(page, info, [390, 600], `${PRI}?seccion=3`, 'pri-ver');
  await fotoCon(page, info, BASICOS, `${PRI}?seccion=3`, 'pri-editar', async () => cambiar(page, null, ' Un punto nuevo.'));
  await fotoCon(page, info, BASICOS, `${PRI}?seccion=3`, 'pri-fondo', async () => {
    await cambiar(page, null, ' Un punto nuevo.');
    await cuenta(page, 38);
    const hoja = await abrirHoja(page, true);
    await expect(hoja.getByText(/38 alumnas/)).toBeVisible();
  });
  for (const [nombre, fondo, texto] of [
    ['pri-listo', false, 'Listo. El Aviso de privacidad ya está al día.'],
    ['pri-listo-fondo', true, 'Listo. Se les pedirá aceptarlo al entrar.'],
  ] as const) {
    await fotoCon(page, info, [390, 768, 1280], `${PRI}?seccion=3`, nombre, async () => {
      await cambiar(page, null, ' Un punto nuevo.');
      await page.route(/\/panel\/ajustes\/textos\//, sinGuardar([[' Un punto nuevo.', '']]));
      const hoja = await abrirHoja(page, fondo);
      await hoja.getByRole('button', { name: fondo ? 'Guardar y pedirles que acepten' : 'Guardar sin pedirles nada' }).click();
      await expect(page.getByText(texto)).toBeVisible();
    });
  }
  // D4: la Introducción abierta y cambiada (la del Aviso de privacidad: la de los Términos de arranque está vacía).
  await fotoCon(page, info, [390, 768, 1280], `${PRI}?seccion=intro`, 'intro-editar', async () => cambiar(page, null, ' Léelo con calma.'));
  // Los Términos al abrir: con dos columnas, en la sección 1 (su Introducción está vacía; p14-d.js:119).
  await fotoCon(page, info, [390, 768, 1280], TER, 'ter-doc');
});

test('D3: el Permiso de salud, su hoja y su «Listo»', async ({ page }, info) => {
  await fotoCon(page, info, TODOS, SAL, 'sal-ver');
  await fotoCon(page, info, BASICOS, SAL, 'sal-editar', async () => cambiar(page, 'en clase', 'en clase y en recepción'));
  for (const [nombre, fondo] of [
    ['sal-hoja', true],
    ['sal-hoja-corr', false],
  ] as const) {
    await fotoCon(page, info, [390, 600, 768, 1280], SAL, nombre, async () => {
      await cambiar(page, null, ' Una frase nueva.');
      await abrirHoja(page, fondo);
    });
  }
  for (const [nombre, fondo, texto] of [
    ['sal-listo', false, 'Listo. El Permiso de salud ya está al día.'],
    ['sal-listo-fondo', true, 'Listo. Les avisamos en su app.'],
  ] as const) {
    await fotoCon(page, info, [390, 1280], SAL, nombre, async () => {
      await cambiar(page, null, ' Una frase nueva.');
      await page.route(/\/panel\/ajustes\/textos\//, sinGuardar([[' Una frase nueva.', '']]));
      const hoja = await abrirHoja(page, fondo);
      await hoja.getByRole('button', { name: fondo ? 'Guardar y avisarles' : 'Guardar sin pedirles nada' }).click();
      await expect(page.getByText(texto)).toBeVisible();
    });
  }
});

test('D5, D7 y D10: sin cambios, cambiada, los errores y los anchos', async ({ page }, info) => {
  await fotoCon(page, info, TODOS, `${TER}?seccion=2`, 'sin-cambios', async () => {
    await expect(page.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
  });
  await fotoCon(page, info, BASICOS, `${TER}?seccion=2`, 'editar', async () => ochoHoras(page));
  const errores: [string, (p: Page) => Promise<void>, string][] = [
    ['err-lista', async (p) => cambiar(p, null, '\n• '), 'Hay un punto de la lista vacío.'],
    [
      'err-titulo',
      async (p) => {
        await p.getByLabel('Título de la sección').fill('');
      },
      'Cada sección lleva su título.',
    ],
    [
      'err-texto',
      async (p) => {
        await caja(p).focus();
        await p.keyboard.press('Control+A');
        await p.keyboard.press('Delete');
      },
      'Cada sección lleva al menos un párrafo o una lista.',
    ],
  ];
  for (const [nombre, hacer, texto] of errores) {
    await fotoCon(page, info, [390, 768, 1024, 1280], `${TER}?seccion=2`, nombre, async () => {
      await hacer(page);
      const hoja = await abrirHoja(page, false);
      await hoja.getByRole('button', { name: 'Guardar sin pedirles nada' }).click();
      await expect(page.getByRole('main').getByRole('alert').filter({ hasText: texto })).toBeVisible();
    });
  }
  await fotoCon(
    page,
    info,
    [390, 768, 1280],
    `${TER}?seccion=2`,
    'err-red',
    async () => {
      await ochoHoras(page);
      await page.context().setOffline(true);
      const hoja = await abrirHoja(page, false);
      await hoja.getByRole('button', { name: 'Guardar sin pedirles nada' }).click();
      await expect(page.getByRole('main').getByRole('alert')).toHaveText('No se pudo guardar. Revisa tu internet y vuelve a intentar.');
    },
    () => page.context().setOffline(false),
  );
  let soltar: () => void = () => {};
  await fotoCon(
    page,
    info,
    [390, 1280],
    `${TER}?seccion=2`,
    'guardando',
    async () => {
      await ochoHoras(page);
      await page.route(/\/panel\/ajustes\/textos\//, async (route) => {
        if (route.request().method() !== 'POST' || !(route.request().postData() ?? '').includes('"documento"')) return route.fallback();
        await new Promise<void>((listo) => (soltar = listo));
        await route.abort().catch(() => {});
      });
      const hoja = await abrirHoja(page, false);
      await hoja.getByRole('button', { name: 'Guardar sin pedirles nada' }).click();
      await expect(page.getByRole('button', { name: 'Guardando…' })).toBeVisible();
    },
    async () => soltar(),
  );
});

test('D6: alguien cambió esto mientras lo veías', async ({ page }, info) => {
  const choque = async () => {
    await ochoHoras(page);
    await page.route(/\/panel\/ajustes\/textos\//, sinGuardar([['8 horas', '6 horas']], true));
    const hoja = await abrirHoja(page, false);
    await hoja.getByRole('button', { name: 'Guardar sin pedirles nada' }).click();
    await expect(page.getByText('Alguien cambió esto mientras lo veías.')).toBeVisible();
  };
  await fotoCon(page, info, TODOS, `${TER}?seccion=2`, 'choque', choque);
  await fotoCon(page, info, [390, 1280], `${TER}?seccion=2`, 'choque-visto', async () => {
    await choque();
    await page.getByRole('button', { name: 'Ver el que quedó guardado' }).click();
    await expect(page.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
  });
  await fotoCon(page, info, [390, 1280], `${TER}?seccion=2`, 'choque-listo', async () => {
    await choque();
    // Sin volver a preguntar «¿Qué tanto cambió?».
    await page.getByRole('button', { name: 'Guardar mi texto' }).click();
    await expect(page.getByText('Listo. Los Términos ya están al día.')).toBeVisible();
    await expect(page.getByRole('dialog', { name: '¿Qué tanto cambió?' })).toHaveCount(0);
  });
});

test('D8: «¿Qué tanto cambió?» con la cuenta de alumnas', async ({ page }, info) => {
  for (const [nombre, como, fondo] of [
    ['hoja-si', 38, true],
    ['hoja-corr', 38, false],
    ['hoja-llega', 'llega', true],
    ['hoja-falla', 'falla', true],
    ['hoja-una', 1, true],
    ['hoja-cero', 0, true],
  ] as const) {
    let soltar: () => void = () => {};
    await fotoCon(
      page,
      info,
      nombre === 'hoja-si' || nombre === 'hoja-llega' ? [390, 600, 768, 1023, 1280] : BASICOS,
      `${TER}?seccion=2`,
      nombre,
      async () => {
        await ochoHoras(page);
        soltar = await cuenta(page, como);
        const hoja = await abrirHoja(page, fondo);
        if (como === 'falla') await expect(hoja.getByText(/Se les pide aceptarlo al entrar/)).toBeVisible();
        if (typeof como === 'number' && fondo) await expect(hoja.getByText(como === 0 ? /Hoy no hay alumnas/ : new RegExp(`a ${como} alumna`))).toBeVisible();
      },
      async () => soltar(),
    );
  }
});

test.describe('sin el permiso', () => {
  test.use({ storageState: COACH });
  // La coach entra a Textos legales por la dirección: lo que ve en vez de la lista.
  test('textos legales, la coach', async ({ page }, info) => {
    await fotoCon(page, info, [390, 1280], RUTA, 'sin-acceso', async () => {
      await expect(page.getByRole('link', { name: /Términos y condiciones/ })).toHaveCount(0);
    });
  });
});

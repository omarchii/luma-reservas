import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, ANCHOS, NUEVA_CEL, NUEVA_COMPU, NUNCA, SIN_CLASES_CEL, SIN_CLASES_COMPU, VENCIDA_COMPU, abrirUnaClase, esComputadora, visit } from './alumna-helpers';
import { fotoFija } from './capturas-comun';

// Capturas de cada pantalla del 2c, para compararlas con referencia-2c (spec, sección 9, «Fidelidad»).
// Solo con CAPTURAS=1. Quedan en fidelidad/alumna/ (no va a git).
//
// Se corre sola (`... playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora capturas-2c`),
// con su propia base recién preparada (el servidor la prepara al arrancar). Dos cosas se gastan una vez por base, y las otras
// pruebas también las necesitan: el aviso de «sin clases» de Lucía (sin-clases.alumna.ts) y la primera reserva de «Nueva»
// (reservar.alumna.ts, con su pregunta de recordatorios). Si se corre junto con ellas, que sea en otra corrida.
// Cada captura sale con fotoFija (capturas-comun.ts), como la red de la base compartida (pnpm red alumna): sin animaciones
// y sin reloj. Las horas, las fechas, «hace N min», las cuentas regresivas (también su aro) y el saludo se escriben fijos en
// la imagen («12:00», «7 de diciembre», «1 h 30 min»):
// al compararla con el dibujo, esas letras no son las de la app.
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
// El servidor de desarrollo compila cada pantalla la primera vez que se abre.
test.setTimeout(120_000);

async function foto(page: Page, nombre: string) {
  // El cursor a una orilla: si se queda sobre un botón, sale con su color de «al pasar el cursor».
  await page.mouse.move(0, 0);
  // A que terminen las entradas (la hoja que sube, la ventana) y los efectos que duran más (las palomitas, el talón).
  await page.waitForTimeout(1500);
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished.catch(() => undefined))));
  const ancho = esComputadora(page) ? 'computadora' : 'celular';
  await fotoFija(page, `fidelidad/alumna/${ancho}/2c-${nombre}.png`);
  // ¿La hoja o ventana pide bajar para verla completa? Sin hoja en pantalla, evaluate esperaría hasta el límite: primero se cuenta.
  const hoja = page.getByRole('dialog');
  const baja = (await hoja.count()) ? await hoja.first().evaluate((el) => el.scrollHeight - el.clientHeight) : 0;
  if (baja > 2) console.log(`${ancho} · ${nombre}: hay que bajar ${baja} px`);
}

/** Elegir lugar: la hoja en celular, la columna «Tu reserva» en computadora. */
const panel = (page: Page) => (esComputadora(page) ? page.getByRole('complementary', { name: 'Tu reserva' }) : page.getByRole('dialog'));

test('sin cuenta', async ({ page }) => {
  await visit(page, '/');
  await foto(page, 'horario-sin-cuenta');
});

test.describe('con cuenta', () => {
  test.use({ storageState: ALUMNA });

  test('el horario y elegir lugar', async ({ page }) => {
    await visit(page, '/');
    await foto(page, 'horario-dia');
    await page.getByRole('button', { name: 'Ver la semana' }).filter({ visible: true }).click();
    await foto(page, 'horario-semana');
    await page.getByRole('button', { name: 'Ver el día' }).filter({ visible: true }).click();
    await abrirUnaClase(page);
    await foto(page, 'elegir-lugar');
  });

  test('la semana que sigue y el menú de coach', async ({ page }) => {
    await visit(page, '/?vista=semana');
    const siguiente = page.getByRole('button', { name: 'Los 7 días que siguen' });
    if (await siguiente.isEnabled()) {
      await siguiente.click();
      await foto(page, 'horario-semana-siguiente');
    }
    if (!esComputadora(page)) {
      await visit(page, '/?vista=dia');
      await page.getByRole('button', { name: 'Elegir coach' }).click();
      await expect(page.getByRole('menu', { name: 'Ver las clases de' })).toBeVisible();
      await foto(page, 'menu-coach');
    }
  });

  test('Paquetes y «Ver movimientos»', async ({ page }) => {
    await visit(page, '/paquetes');
    await foto(page, 'paquetes');
    await page.getByRole('link', { name: 'Ver movimientos' }).filter({ visible: true }).first().click();
    await expect(page.getByRole('dialog', { name: /movimientos/ })).toBeVisible();
    await foto(page, 'movimientos');
  });

  test('la clase que ya no está en el horario', async ({ page }) => {
    await visit(page, '/clase/00000000-0000-4000-8000-000000000000');
    await expect(panel(page).getByText('Esa clase ya no está en el horario.')).toBeVisible();
    await foto(page, 'clase-ya-no-esta');
  });
});

test.describe('quien nunca ha tenido paquete', () => {
  test.use({ storageState: NUNCA });

  test('Paquetes y el botón apagado', async ({ page }) => {
    await visit(page, '/paquetes');
    await foto(page, 'paquetes-sin-paquete');
    await visit(page, '/');
    await abrirUnaClase(page);
    await expect(panel(page).getByRole('button', { name: /Reservar el lugar/ })).toBeDisabled();
    await foto(page, 'boton-apagado-sin-paquete');
  });
});

test.describe('su paquete venció con clases sin usar', () => {
  test.use({ storageState: VENCIDA_COMPU });

  test('«Tu paquete venció.»', async ({ page }, info) => {
    test.skip(info.project.name !== 'alumna-computadora', 'Solo computadora');
    await visit(page, '/');
    await abrirUnaClase(page);
    await expect(page.getByRole('dialog', { name: 'Tu paquete venció.' })).toBeVisible();
    await foto(page, 'paquete-vencio');
  });
});

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`la primera reserva y sin clases (${ancho})`, () => {
    test('lugar tomado', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      const opts = { viewport: info.project.use.viewport, userAgent: info.project.use.userAgent, baseURL: info.project.use.baseURL };
      const page = await browser.newPage({ storageState: ancho === 'cel' ? NUEVA_CEL : NUEVA_COMPU, ...opts });
      await visit(page, '/');
      // Como reservar.alumna.ts: un día por ancho que Sofía no usa aquí. Nueva pierde el lugar y no reserva.
      const url = await abrirUnaClase(page, ancho === 'cel' ? 4 : 5);
      const p = panel(page);
      const n = (await p.getByRole('group', { name: 'Elige tu reformer' }).getByRole('button', { pressed: true }).getAttribute('aria-label'))!.match(/Reformer (\d+)/)![1];
      const otra = await browser.newPage({ storageState: ALUMNA, ...opts });
      await otra.goto(url);
      await panel(otra).getByRole('button', { name: new RegExp(`^Reformer ${n}, `) }).click();
      await panel(otra).getByRole('button', { name: `Reservar el lugar ${n}` }).click();
      await expect(otra).toHaveURL(/\/hecha$/, { timeout: 60_000 });
      await otra.close();
      await p.getByRole('button', { name: `Reservar el lugar ${n}` }).click();
      await expect(p.getByRole('region', { name: 'El salón' }).getByRole('alert')).toHaveText('Alguien tomó ese lugar. Elige otro.');
      await foto(page, 'lugar-tomado');
      await page.close();
      // Sofía ya tiene lugar en esa clase: «La clase ya no se puede reservar», caso 5.
      const sofia = await browser.newPage({ storageState: ALUMNA, ...opts });
      await sofia.goto(url);
      await expect(panel(sofia).getByText('Ya tienes lugar en esta clase.')).toBeVisible();
      await foto(sofia, 'ya-tienes-lugar');
      await sofia.close();
    });

    test('reserva hecha y lo que sigue', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      const page = await browser.newPage({ storageState: ancho === 'cel' ? NUEVA_CEL : NUEVA_COMPU, viewport: info.project.use.viewport, userAgent: info.project.use.userAgent, baseURL: info.project.use.baseURL });
      await page.addInitScript(() => Object.defineProperty(Notification, 'permission', { get: () => 'default' }));
      await visit(page, '/');
      await abrirUnaClase(page);
      await panel(page).getByRole('button', { name: /^Reservar el lugar \d+$/ }).click();
      await expect(page).toHaveURL(/\/hecha$/, { timeout: 60_000 });
      if (esComputadora(page)) {
        await foto(page, 'reserva-hecha');
        await page.getByRole('button', { name: 'Seguir en el horario' }).click();
      }
      await expect(page.getByRole('dialog', { name: '¿Te recordamos tu clase?' })).toBeVisible();
      await foto(page, 'te-recordamos');
      if (!esComputadora(page)) {
        await page.getByRole('dialog', { name: '¿Te recordamos tu clase?' }).getByRole('button', { name: 'Cerrar' }).click();
        await foto(page, 'pon-luma-en-tu-inicio');
        // En celular «¿Te recordamos tu clase?» sube sola sobre Reserva hecha a los 1.2 s: su captura va al final, ya sin hojas encima.
        await page.getByRole('button', { name: 'Entendido' }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await foto(page, 'reserva-hecha');
      }
      await page.close();
    });

    test('sin clases', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      const page = await browser.newPage({ storageState: ancho === 'cel' ? SIN_CLASES_CEL : SIN_CLASES_COMPU, viewport: info.project.use.viewport, userAgent: info.project.use.userAgent, baseURL: info.project.use.baseURL });
      await visit(page, '/');
      await abrirUnaClase(page);
      await expect(page.getByRole('dialog', { name: /se acabaron|otra ronda/ })).toBeVisible();
      await foto(page, 'sin-clases-aviso');
      await page.getByRole('dialog', { name: /se acabaron|otra ronda/ }).getByRole('button', { name: 'Cerrar' }).click();
      await abrirUnaClase(page);
      await foto(page, 'sin-clases-despues');
      await page.close();
    });
  });
}

/**
 * «Ya pasó» y «Reservas cerradas» dependen de la hora y las ven todas en el horario de hoy: con una clase de verdad en la
 * base cambiarían las demás fotos del horario, y esperar a que una empiece depende de lo que tarde la corrida. Por eso la
 * base no se toca: en esta página, lo que manda el servidor al entrar al horario (la respuesta de la navegación, no el HTML)
 * llega con las dos primeras clases del primer día ya pasadas y la tercera cerrada, con los textos de `stateLabel`
 * (lib/alumna/horario.ts). Lo demás, también cómo se pinta, es lo de la app. A la hora de la red, la primera es la única de
 * la mañana: en la lista sale como «Las clases de la mañana ya pasaron.».
 */
async function conPasadaYCerrada(page: Page) {
  await page.addInitScript(() => {
    type Clase = { id: string; date: string; time: string; state: string; label: string };
    const CLASE = /\{"id":"[0-9a-f-]{36}","date":"[^{}]*\}/g;
    const pedir = window.fetch.bind(window);
    window.fetch = async (...que) => {
      const r = await pedir(...que);
      if (!r.headers.get('content-type')?.startsWith('text/x-component')) return r;
      const texto = await r.text();
      const clases = new Map((texto.match(CLASE) ?? []).map((t) => JSON.parse(t) as Clase).filter((c) => c.state).map((c) => [c.id, c]));
      const enOrden = [...clases.values()].sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
      const cambios = new Map([
        [enOrden[0]?.id, { state: 'paso', label: 'Ya pasó' }],
        [enOrden[1]?.id, { state: 'paso', label: 'Ya pasó' }],
        [enOrden[2]?.id, { state: 'cerrada', label: 'Reservas cerradas' }],
      ]);
      // Lo que tiene que enseñar la app con esos estados, sacado de lo mismo que se le manda (la hora de la corrida decide cuántas
      // clases tiene hoy y cuántas ya pasaron de verdad, y cuáles quedan juntas en un turno que `DayList` resume en un renglón).
      const finales = enOrden.map((c) => ({ ...c, ...(cambios.get(c.id) ?? {}) }));
      const dia = finales.filter((c) => c.date === enOrden[0]?.date);
      const turnoCompleto = (turno: string) => dia.filter((c) => (c as Clase & { turno: string }).turno === turno).every((c) => c.state === 'paso');
      const visibles = dia.filter((c) => c.state === 'paso' && !turnoCompleto((c as Clase & { turno: string }).turno)).length;
      const w = window as unknown as { __horarioEsperado?: { visibles: number; cerradaDia: number; paso: number; cerrada: number } };
      if (enOrden.length > 0) w.__horarioEsperado = { visibles, cerradaDia: dia.filter((c) => c.state === 'cerrada').length, paso: finales.filter((c) => c.state === 'paso').length, cerrada: finales.filter((c) => c.state === 'cerrada').length };
      const cuerpo = texto.replace(CLASE, (t) => {
        const c = JSON.parse(t) as Clase;
        return cambios.has(c.id) ? JSON.stringify({ ...c, ...cambios.get(c.id) }) : t;
      });
      const nueva = new Response(cuerpo, { status: r.status, statusText: r.statusText, headers: r.headers });
      // Next lee la dirección de la respuesta, y una hecha a mano no la trae.
      Object.defineProperties(nueva, { url: { value: r.url }, redirected: { value: r.redirected } });
      return nueva;
    };
  });
}

// Repaso de fidelidad (C8). Solo mira: al final regresa a «Ver el día», que es como estaba.
test.describe('una clase que ya pasó y una con las reservas cerradas', () => {
  test.use({ storageState: ALUMNA });

  test('por día y por semana', async ({ page }) => {
    await conPasadaYCerrada(page);
    await visit(page, '/paquetes');
    // Al horario por el menú: así llega como navegación y no como página nueva.
    await page.locator('a[href="/"]').filter({ visible: true, hasText: 'Reservar' }).first().click();
    const main = page.getByRole('main');
    // A la hora de la red salen 1 «Ya pasó» (la otra queda en «Las clases de la mañana ya pasaron.»), 2 en la semana y 1 cerrada;
    // a otra hora cambian las clases que hay hoy, y lo esperado sale de lo mismo que se le mandó a la página.
    const leer = () => page.evaluate(() => (window as unknown as { __horarioEsperado?: { visibles: number; cerradaDia: number; paso: number; cerrada: number } }).__horarioEsperado);
    await expect.poll(leer, { message: 'el horario llegó con clases' }).toBeDefined();
    const esperado = (await leer())!;
    // Con las tres primeras clases cambiadas, la semana siempre trae al menos dos que ya pasaron y una cerrada.
    expect(esperado.paso).toBeGreaterThanOrEqual(2);
    expect(esperado.cerrada).toBeGreaterThanOrEqual(1);
    await expect(main.getByText('Ya pasó', { exact: true }).filter({ visible: true })).toHaveCount(esperado.visibles);
    await expect(main.getByText('Reservas cerradas', { exact: true }).filter({ visible: true })).toHaveCount(esperado.cerradaDia);
    await foto(page, 'horario-dia-paso-cerrada');
    await page.getByRole('button', { name: 'Ver la semana' }).filter({ visible: true }).click();
    const semana = page.getByRole('region', { name: 'Las clases de la semana' });
    await expect(semana.locator('.sr-only').filter({ hasText: /, ya pasó$/ })).toHaveCount(esperado.paso);
    await expect(semana.locator('.sr-only').filter({ hasText: /, reservas cerradas$/ })).toHaveCount(esperado.cerrada);
    await foto(page, 'horario-semana-paso-cerrada');
    if (!esComputadora(page)) {
      // En celular la cerrada y la nota del punto gris quedan abajo.
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await foto(page, 'horario-semana-paso-cerrada-abajo');
      await page.evaluate(() => window.scrollTo(0, 0));
    }
    await Promise.all([
      page.waitForResponse((r) => r.request().method() === 'POST' && r.request().headers()['next-action'] !== undefined),
      page.getByRole('button', { name: 'Ver el día' }).filter({ visible: true }).click(),
    ]);
  });
});

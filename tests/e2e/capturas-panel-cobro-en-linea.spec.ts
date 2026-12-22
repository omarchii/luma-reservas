import { expect, test, type Page, type Route, type TestInfo } from '@playwright/test';
import { fotoFija } from './capturas-comun';
import { DUENA, INICIO_DATOS, RECEPCION, visit } from './helpers';

// H9 (plan de las pantallas de la compra en el panel): el grupo «Cobro en línea» en Ajustes › Políticas, con la escena del
// dibujo aprobado el 2026-12-20 (1797790293-4a3b; `p16cob-cel`, `p16cob-tab`, `p16cob-pc`; DIBUJO-s.md §4): 30 min para
// pagar y 10 de lugar apartado, «Tarjeta» (o «Tarjeta y Apple Pay» si Conekta ofrece las cuatro). La escena la arma la página
// solo en pruebas (`?cobro=`, `?ofrece=varias`, `?pago=`, `?lugar=`; page.tsx), sin tocar la base ni la pasarela. Nada se
// guarda: las acciones (POST) pasan cuando el servidor no escribe (encender sin pasarela, apagar lo ya apagado), se detienen
// para los «…ando», o van al servidor con algo que niega sin escribir y su «no» se cambia por lo que pide la foto.
// Solo con CAPTURAS=1; quedan en fidelidad/panel/<ancho>/cobro-<estado>.png. Con hoja, a 390 dice lo que mide (tope 85 %).
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
test.setTimeout(600_000);

const RUTA = '/panel/ajustes/politicas';
const SALIDA = process.env.CAP_SALIDA ?? 'fidelidad/panel';
const ALTO: Record<number, number> = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
/** La página, en los cinco anchos; las hojas, a 390, 768 y 1280 (las tres fotos del dibujo). */
const anchosDe = (info: TestInfo, conHoja: boolean) =>
  info.project.name === 'telefono' ? [390, 768] : info.project.name === 'computadora' ? (conHoja ? [1280] : [1024, 1280, 1440]) : [];

type Trato = { tipo: 'pasa' } | { tipo: 'detiene' } | { tipo: 'contesta'; respuesta: unknown };
async function fingir(page: Page) {
  const t: { trato: Trato } = { trato: { tipo: 'pasa' } };
  const detenidas: Route[] = [];
  await page.route(`**${RUTA}*`, async (r) => {
    const req = r.request();
    if (req.method() !== 'POST') {
      if (req.resourceType() === 'document') for (const d of detenidas.splice(0)) await d.abort().catch(() => undefined);
      return r.continue();
    }
    const trato = t.trato;
    if (trato.tipo === 'detiene') return void detenidas.push(r);
    if (trato.tipo === 'pasa') return r.continue();
    // Con algo que no pasa su esquema, el servidor dice que no sin escribir; ese «no» pasa a ser la respuesta de la foto.
    const response = await r.fetch({ postData: '[{"x":1}]' });
    const texto = await response.text();
    const body = texto.replace(/\{"ok":false[^\n]*/, JSON.stringify(trato.respuesta));
    if (body === texto) throw new Error(`La acción no contestó que no: ${texto.slice(0, 300)}`);
    return r.fulfill({ response, body });
  });
  return t;
}

/** La foto en cada ancho: la página (entera) o, con `abrir`, lo que se ve con la hoja; a 390, lo que mide la hoja. */
async function foto(page: Page, info: TestInfo, ruta: string, nombre: string, abrir?: () => Promise<void>, despues?: () => Promise<void>) {
  for (const ancho of anchosDe(info, !!abrir)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, ruta);
    await expect(page.getByRole('main').getByText('Cobrar en línea')).toBeVisible();
    if (abrir) {
      // Los renglones entran en 0.25 s (`luma-entra`). Si se tocan antes, Playwright reintenta bajando la página y la foto
      // sale con lo de atrás recorrido. Solo las que corren: una en pausa nunca acaba y colgaría la espera.
      await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished.catch(() => undefined))));
      await abrir();
    }
    await page.mouse.move(1, 1);
    await fotoFija(page, `${SALIDA}/${ancho}/cobro-${nombre}.png`, { fullPage: !abrir });
    const hoja = page.getByRole('dialog');
    if (abrir && ancho === 390 && (await hoja.count()) > 0) {
      const caja = await hoja.boundingBox();
      console.log(`MIDE cobro-${nombre}: alto ${Math.round(caja?.height ?? 0)} de 844 (${Math.round(((caja?.height ?? 0) / 844) * 100)} %)`);
    }
    if (despues) await despues();
  }
}

const NO_SE_GUARDO = 'No se pudo guardar. Revisa tu internet y vuelve a intentar.';
const lectura = (extra: Record<string, unknown> = {}) => ({ activo: false, formas: ['tarjeta'], ofrece: ['tarjeta'], minutosCobro: 30, minutosApartado: 10, motivo: null, puedeCambiar: true, ...extra });

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });

  test('cobro en línea: cómo está', async ({ page }, info) => {
    for (const est of ['apag', 'enc', 'sinp', 'prueba', 'sinf', 'min']) await foto(page, info, `${RUTA}?cobro=${est}`, est);
    await foto(page, info, `${RUTA}?cobro=apag&ofrece=varias`, 'apag-varias');
  });

  test('cobro en línea: el interruptor pregunta', async ({ page }, info) => {
    const hoja = page.getByRole('dialog');
    const t = await fingir(page);
    const tocar = () => page.getByRole('main').getByRole('switch', { name: 'Cobrar en línea' }).click();
    await foto(page, info, `${RUTA}?cobro=apag`, 'encender', async () => {
      await tocar();
      await expect(hoja).toHaveAccessibleName('¿Encender el cobro en línea?');
      await expect(hoja.getByRole('button', { name: 'Cerrar' })).toHaveCount(0); // pregunta: su «No…» y sin ✕ (D-67, D-69)
    });
    await foto(page, info, `${RUTA}?cobro=apag`, 'encender-guardando', async () => {
      t.trato = { tipo: 'detiene' };
      await tocar();
      await hoja.getByRole('button', { name: 'Sí, encender' }).click();
      await expect(hoja.getByRole('button', { name: 'Encendiendo…' })).toBeVisible();
    }, async () => void (t.trato = { tipo: 'pasa' }));
    await foto(page, info, `${RUTA}?cobro=apag`, 'encender-error', async () => {
      await tocar();
      await page.context().setOffline(true);
      await hoja.getByRole('button', { name: 'Sí, encender' }).click();
      await expect(hoja.getByRole('alert')).toHaveText(NO_SE_GUARDO);
    }, () => page.context().setOffline(false));
    // Al encender ya no se podía: aquí no hay pasarela, así que el servidor de verdad lo niega sin escribir.
    await foto(page, info, `${RUTA}?cobro=apag`, 'encender-ya-no', async () => {
      await tocar();
      await hoja.getByRole('button', { name: 'Sí, encender' }).click();
      await expect(hoja.getByRole('alert')).toHaveText('Falta conectar la cuenta de Conekta. Avísale a Soporte.');
      await expect(hoja.getByRole('button', { name: 'Sí, encender' })).toBeDisabled();
    });
    await foto(page, info, `${RUTA}?cobro=enc`, 'apagar', async () => {
      await tocar();
      await expect(hoja).toHaveAccessibleName('¿Apagar el cobro en línea?');
      await expect(hoja.getByRole('button', { name: 'Cerrar' })).toHaveCount(0); // pregunta: su «No…» y sin ✕ (D-67, D-69)
    });
    await foto(page, info, `${RUTA}?cobro=enc`, 'apagar-guardando', async () => {
      t.trato = { tipo: 'detiene' };
      await tocar();
      await hoja.getByRole('button', { name: 'Sí, apagar' }).click();
      await expect(hoja.getByRole('button', { name: 'Apagando…' })).toBeVisible();
    }, async () => void (t.trato = { tipo: 'pasa' }));
    // Apagar lo que en la base ya está apagado no escribe nada.
    await foto(page, info, `${RUTA}?cobro=enc`, 'apagar-listo', async () => {
      await tocar();
      await hoja.getByRole('button', { name: 'Sí, apagar' }).click();
      await expect(page.getByText('Listo. Ya no se cobra en línea.')).toBeVisible();
    });
  });

  test('cobro en línea: las formas de pago', async ({ page }, info) => {
    const hoja = page.getByRole('dialog');
    const t = await fingir(page);
    const abrir = async () => {
      await page.getByRole('main').getByRole('button', { name: /^Formas de pago/ }).click();
      await expect(hoja).toHaveAccessibleName('¿Con qué pueden pagar?');
      await expect(hoja.getByRole('button', { name: 'Cerrar' })).toHaveCount(1); // formulario: con ✕ y sin negación
    };
    const RUTA_V = `${RUTA}?cobro=apag&ofrece=varias`;
    await foto(page, info, RUTA_V, 'formas', async () => {
      await abrir();
      await expect(hoja.getByRole('button', { name: 'Cambia alguna primero' })).toBeDisabled();
    });
    await foto(page, info, RUTA_V, 'formas-cambia', async () => {
      await abrir();
      await hoja.getByRole('button', { name: 'Google Pay' }).click();
      await expect(hoja.getByRole('button', { name: 'Guardar 3 formas' })).toBeEnabled();
    });
    await foto(page, info, RUTA_V, 'formas-tope', async () => {
      await abrir();
      await hoja.getByRole('button', { name: 'Tarjeta', exact: true }).click();
      await hoja.getByRole('button', { name: 'Apple Pay' }).click();
      await expect(hoja.getByRole('button', { name: 'Deja al menos una' })).toBeDisabled();
    });
    await foto(page, info, RUTA_V, 'formas-guardando', async () => {
      t.trato = { tipo: 'detiene' };
      await abrir();
      await hoja.getByRole('button', { name: 'Google Pay' }).click();
      await hoja.getByRole('button', { name: 'Guardar 3 formas' }).click();
      await expect(hoja.getByRole('button', { name: 'Guardando…' })).toBeVisible();
    }, async () => void (t.trato = { tipo: 'pasa' }));
    await foto(page, info, RUTA_V, 'formas-error', async () => {
      await abrir();
      await hoja.getByRole('button', { name: 'Google Pay' }).click();
      await page.context().setOffline(true);
      await hoja.getByRole('button', { name: 'Guardar 3 formas' }).click();
      await expect(hoja.getByRole('alert')).toHaveText(NO_SE_GUARDO);
    }, () => page.context().setOffline(false));
    await foto(page, info, RUTA_V, 'formas-listo', async () => {
      t.trato = { tipo: 'contesta', respuesta: { ok: true, data: { antes: { activo: false, formas: ['tarjeta', 'apple_pay'], minutosCobro: 30 }, lectura: lectura() } } };
      await abrir();
      await hoja.getByRole('button', { name: 'Google Pay' }).click();
      await hoja.getByRole('button', { name: 'Guardar 3 formas' }).click();
      await expect(page.getByText('Listo. Ya se puede pagar con tarjeta, Apple Pay y Google Pay.')).toBeVisible();
    }, async () => void (t.trato = { tipo: 'pasa' }));
    // Sin ninguna elegida (y una sola que ofrecer), el renglón sí se toca para elegirla.
    await foto(page, info, `${RUTA}?cobro=sinf`, 'formas-sin', async () => {
      await abrir();
      await hoja.getByRole('button', { name: 'Tarjeta', exact: true }).click();
      await expect(hoja.getByRole('button', { name: 'Guardar', exact: true })).toBeEnabled();
    });
  });

  test('cobro en línea: los minutos', async ({ page }, info) => {
    const hoja = page.getByRole('dialog');
    const t = await fingir(page);
    const abrirCobro = async () => {
      await page.getByRole('main').getByRole('button', { name: /^Tiempo para pagar/ }).click();
      await expect(hoja).toHaveAccessibleName('¿Cuánto tiene para pagar?');
      await expect(hoja.getByRole('button', { name: 'Cerrar' })).toHaveCount(1); // formulario: con ✕ y sin negación
    };
    const abrirLugar = async () => {
      await page.getByRole('main').getByRole('button', { name: /^Tiempo del lugar apartado/ }).click();
      await expect(hoja).toHaveAccessibleName('¿Cuánto se le guarda su lugar?');
      await expect(hoja.getByRole('button', { name: 'Cerrar' })).toHaveCount(1); // formulario: con ✕ y sin negación
    };
    const mas = (n: number) => async () => {
      for (let i = 0; i < n; i++) await hoja.getByRole('button', { name: 'Más' }).click();
    };
    await foto(page, info, `${RUTA}?cobro=apag`, 'pago', abrirCobro);
    await foto(page, info, `${RUTA}?cobro=apag`, 'pago-cambia', async () => {
      await abrirCobro();
      await mas(3)();
      await expect(hoja.getByRole('button', { name: 'Dejarlo en 45 min' })).toBeEnabled();
    });
    // En su tope: el lugar apartado dura 20 (`?lugar=20`).
    await foto(page, info, `${RUTA}?cobro=apag&lugar=20`, 'pago-tope', async () => {
      await abrirCobro();
      await hoja.getByRole('button', { name: 'Menos' }).click();
      await hoja.getByRole('button', { name: 'Menos' }).click();
      await expect(hoja.getByText('No puede ser menos que el lugar apartado: 20\u00a0min.')).toBeVisible();
      await expect(hoja.getByRole('button', { name: 'Menos' })).toBeDisabled();
    });
    await foto(page, info, `${RUTA}?cobro=apag`, 'pago-guardando', async () => {
      t.trato = { tipo: 'detiene' };
      await abrirCobro();
      await mas(3)();
      await hoja.getByRole('button', { name: 'Dejarlo en 45 min' }).click();
      await expect(hoja.getByRole('button', { name: 'Guardando…' })).toBeVisible();
    }, async () => void (t.trato = { tipo: 'pasa' }));
    await foto(page, info, `${RUTA}?cobro=apag`, 'pago-error', async () => {
      await abrirCobro();
      await mas(3)();
      await page.context().setOffline(true);
      await hoja.getByRole('button', { name: 'Dejarlo en 45 min' }).click();
      await expect(hoja.getByRole('alert')).toHaveText(NO_SE_GUARDO);
    }, () => page.context().setOffline(false));
    // Alguien subió el lugar apartado a 20 mientras tanto (escena `?lugar=15`, que deja bajar a 15).
    await foto(page, info, `${RUTA}?cobro=apag&lugar=15`, 'pago-choque', async () => {
      t.trato = { tipo: 'contesta', respuesta: { ok: false, message: 'El lugar apartado ya dura 20 min. El pago no puede durar\u00a0menos.', field: 'minutosCobro' } };
      await abrirCobro();
      for (let i = 0; i < 3; i++) await hoja.getByRole('button', { name: 'Menos' }).click();
      await hoja.getByRole('button', { name: 'Dejarlo en 15 min' }).click();
      await expect(hoja.getByRole('alert')).toHaveText('El lugar apartado ya dura 20 min. El pago no puede durar\u00a0menos.');
      // Como el dibujo (p16b.js:99): el botón y el «−», apagados hasta que cambie el número.
      await expect(hoja.getByRole('button', { name: 'Cambia el número primero' })).toBeDisabled();
      await expect(hoja.getByRole('button', { name: 'Menos' })).toBeDisabled();
    }, async () => void (t.trato = { tipo: 'pasa' }));
    await foto(page, info, `${RUTA}?cobro=apag`, 'pago-listo', async () => {
      t.trato = { tipo: 'contesta', respuesta: { ok: true, data: { antes: { activo: false, formas: ['tarjeta'], minutosCobro: 30 }, lectura: lectura({ minutosCobro: 45 }) } } };
      await abrirCobro();
      await mas(3)();
      await hoja.getByRole('button', { name: 'Dejarlo en 45 min' }).click();
      await expect(page.getByText('Listo. Tiempo para pagar: 45 min.')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Deshacer' })).toBeVisible();
    }, async () => void (t.trato = { tipo: 'pasa' }));
    await foto(page, info, `${RUTA}?cobro=apag`, 'lugar', abrirLugar);
    await foto(page, info, `${RUTA}?cobro=apag`, 'lugar-cambia', async () => {
      await abrirLugar();
      await mas(1)();
      await expect(hoja.getByRole('button', { name: 'Dejarlo en 15 min' })).toBeEnabled();
    });
    // En su tope: el pago dura 15 (`?pago=15`).
    await foto(page, info, `${RUTA}?cobro=apag&pago=15`, 'lugar-tope', async () => {
      await abrirLugar();
      await mas(1)();
      await expect(hoja.getByText('No puede pasar del tiempo para pagar: 15\u00a0min.')).toBeVisible();
      await expect(hoja.getByRole('button', { name: 'Más' })).toBeDisabled();
    });
    // La escena del dibujo (p16b.js:105): el lugar en 20 y alguien bajó el pago a 15 mientras tanto.
    await foto(page, info, `${RUTA}?cobro=apag`, 'lugar-choque', async () => {
      t.trato = { tipo: 'contesta', respuesta: { ok: false, message: 'El tiempo para pagar ya es de 15 min. Su lugar no puede durar\u00a0más.', field: 'minutosApartado' } };
      await abrirLugar();
      await mas(2)();
      await hoja.getByRole('button', { name: 'Dejarlo en 20 min' }).click();
      await expect(hoja.getByRole('alert')).toHaveText('El tiempo para pagar ya es de 15 min. Su lugar no puede durar\u00a0más.');
      // El botón y el «+», apagados hasta que cambie el número.
      await expect(hoja.getByRole('button', { name: 'Cambia el número primero' })).toBeDisabled();
      await expect(hoja.getByRole('button', { name: 'Más' })).toBeDisabled();
    }, async () => void (t.trato = { tipo: 'pasa' }));
    await foto(page, info, `${RUTA}?cobro=apag`, 'lugar-listo', async () => {
      t.trato = { tipo: 'contesta', respuesta: { ok: true, data: { antes: 10, despues: 15, cambio: true } } };
      await abrirLugar();
      await mas(1)();
      await hoja.getByRole('button', { name: 'Dejarlo en 15 min' }).click();
      await expect(page.getByText('Listo. Tiempo del lugar apartado: 15 min.')).toBeVisible();
    }, async () => void (t.trato = { tipo: 'pasa' }));
  });
});

test.describe('Recepción', () => {
  // Recepción solo existe con los datos del Inicio, de Clases o de Ajustes (preparar.setup.ts): en la Red no está, y su foto
  // va fuera de ella, como la de Políticas para Recepción (capturas-ajustes-politicas, con CAPTURAS_AJUSTES=1).
  test.skip(!INICIO_DATOS && !process.env.CAPTURAS_CLASES && !process.env.CAPTURAS_AJUSTES, 'Sin la cuenta de Recepción (corre con CAPTURAS_AJUSTES=1)');
  test.use({ storageState: RECEPCION });

  test('cobro en línea, solo para ver', async ({ page }, info) => {
    await foto(page, info, `${RUTA}?cobro=sinp&ofrece=varias`, 'recepcion');
  });
});

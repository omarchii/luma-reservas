import { expect, test, type Page, type Route, type TestInfo } from '@playwright/test';
import { fotoFija } from './capturas-comun';
import { DUENA, RECEPCION, visit } from './helpers';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_AJUSTES, 'Solo con CAPTURAS=1 y CAPTURAS_AJUSTES=1 (datos de Ajustes).');
test.setTimeout(240_000);

const RUTA = '/panel/ajustes/politicas';
const SALIDA = 'fidelidad/ajustes';
const ALTO: Record<number, number> = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390, 768] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);

/**
 * Cada ancho: la página, lo que la abre (`pc`: desde 1024) y la foto. Con una hoja abierta, solo lo que se ve (la pantalla
 * completa: en la página entera el velo y la hoja salen corridos) y, a 390, lo que mide la hoja (la regla de las hojas: en
 * celular, hasta el 85 % del alto). A 1024, también con la letra «Más grande».
 */
async function fotoCon(page: Page, info: TestInfo, ruta: string, nombre: string, abrir?: (pc: boolean) => Promise<void>, despues?: () => Promise<void>, grande390 = false) {
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, ruta);
    // En celular y tableta abre al llegar «Cobro en línea» (H9, `p16cob`): las hojas de las reglas parten de «Cancelar», como antes.
    if (abrir && ancho < 1024) await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await abrir?.(ancho >= 1024);
    const opciones = { fullPage: !abrir };
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, opciones);
    const hoja = page.getByRole('dialog');
    if (abrir && ancho === 390 && (await hoja.count()) > 0) {
      const caja = await hoja.boundingBox();
      const apoyo = await hoja.locator('p:has(> svg + span)').count();
      const bajo = await hoja.evaluate((el) => (el.getAttribute('aria-describedby') ? 1 : 0));
      console.log(`MIDE ${nombre}: alto ${Math.round(caja?.height ?? 0)} de 844 (${Math.round(((caja?.height ?? 0) / 844) * 100)} %), renglones de apoyo ${apoyo}, bajo el título ${bajo}`);
    }
    if (ancho === 1024 || (grande390 && ancho === 390)) {
      await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
      await fotoFija(page, `${SALIDA}/${ancho}/${nombre}-mas-grande.png`, opciones);
    }
    if (despues) await despues();
  }
}

/*
 * El grupo F (bloque 10, parte 2): los estados de «¿Desde cuándo vale?», «Ya quedó guardado» y el cambio guardado para
 * otro día, sin guardar ni avisar nada. Las acciones de la página van por POST: aquí pasan, se detienen («Guardando…»,
 * «Avisando…», «Quitando…», los huesos) o se contestan con lo que pide cada foto: la acción va al servidor con una regla
 * que no existe (la niega sin tocar nada) y su «no» se cambia por el «sí» de la foto. El cambio para otro día llega con
 * `?programado=` (solo en pruebas, page.tsx).
 */
type Accion = 'previa' | 'cambiar' | 'avisar';
type Trato = { tipo: 'pasa' } | { tipo: 'detiene' } | { tipo: 'contesta'; data: unknown } | { tipo: 'previa'; reservas: number; alumnas: number };
const masDias = (dias: number) => {
  const d = new Date(Date.now() + dias * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Cancun' }).format(d);
};
async function fingir(page: Page) {
  const trato: Record<Accion, Trato> = { previa: { tipo: 'pasa' }, cambiar: { tipo: 'pasa' }, avisar: { tipo: 'pasa' } };
  // Las detenidas se sueltan (abort) al cargar la página otra vez: si no, Chrome las sigue contando como conexiones abiertas
  // y, con varias, la acción siguiente se queda esperando un lugar.
  const detenidas: Route[] = [];
  await page.route(`**${RUTA}*`, async (r) => {
    const req = r.request();
    if (req.method() !== 'POST') {
      if (req.resourceType() === 'document') for (const d of detenidas.splice(0)) await d.abort().catch(() => undefined);
      return r.continue();
    }
    const datos = req.postData() ?? '';
    const accion: Accion = !datos.includes('"marca"') ? 'previa' : datos.includes('"valor"') ? 'cambiar' : 'avisar';
    const t = trato[accion];
    if (t.tipo === 'detiene') return void detenidas.push(r); // se queda esperando: la foto es de mientras
    if (t.tipo === 'pasa') return r.continue();
    if (t.tipo === 'previa') {
      const response = await r.fetch();
      const texto = await response.text();
      return r.fulfill({ response, body: texto.replace(/"reservas":\d+,"alumnas":\d+/, `"reservas":${t.reservas},"alumnas":${t.alumnas}`) });
    }
    // Con una regla que no existe, el servidor contesta que no (REVISA) sin guardar ni avisar; ese «no» pasa a ser el «sí» de la foto.
    const response = await r.fetch({ postData: datos.replace(/"clave":"[^"]*"/, '"clave":"noExiste"') });
    const texto = await response.text();
    const body = texto.replace(/\{"ok":false[^\n]*/, JSON.stringify({ ok: true, data: t.data }));
    if (body === texto) throw new Error(`La acción no contestó que no: ${texto.slice(0, 300)}`);
    return r.fulfill({ response, body });
  });
  return { trato };
}
/** Lo que contesta «Cancela sin perder su clase» al guardarse para dentro de una semana. */
const ENTEXTOS = [{ documento: 'terminos', seccion: 'Política de Cancelación', dice: 'hasta 6 horas antes' }];
const guardada = (aviso: null | { tipo: 'cambia' | 'yaNoCambia'; alumnas: number }, enTextos: unknown[]) => ({
  regla: { clave: 'cancelarHoras', titulo: 'Cancela sin perder su clase', tipo: 'numero', unidad: 'horas', min: 0, max: 72, valor: 6, marca: 'm', conFecha: true, programado: { valor: 8, desde: masDias(7) } },
  antes: 6,
  cambio: true,
  enTextos,
  aviso,
});

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });

  test('políticas', async ({ page }, info) => {
    const hoja = page.getByRole('dialog');
    const cancelar = page.getByRole('main').getByRole('button', { name: /^Cancela sin perder su clase/ });
    await fotoCon(page, info, RUTA, 'politicas');
    await fotoCon(page, info, `${RUTA}?fallar=politicas`, 'politicas-error');
    // Cargando (`loading.tsx`, junto a `carga3(4)`): la página tarda en leer (`?lento=politicas`, solo en pruebas).
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await page.goto(`${RUTA}?lento=politicas`, { waitUntil: 'commit' });
      await expect(page.getByRole('status').filter({ hasText: 'Cargando…' })).toHaveCount(1);
      await fotoFija(page, `${SALIDA}/${ancho}/politicas-cargando.png`);
      await expect(page.getByRole('heading', { level: 2, name: 'Cancelar' })).toBeVisible({ timeout: 15_000 });
    }
    const llegar = page.getByRole('main').getByRole('button', { name: /^Le pedimos llegar/ });
    const abrirLlegar = async (pc: boolean) => {
      if (!pc) await page.getByRole('button', { name: 'Reservar', exact: true }).click();
      await llegar.click();
    };
    await fotoCon(page, info, RUTA, 'politicas-numero', async (pc) => {
      await abrirLlegar(pc);
      await hoja.getByRole('button', { name: 'Más' }).click();
      await expect(hoja.getByRole('button', { name: 'Guardar: 15 min antes' })).toBeVisible();
    });
    // «Cancela sin perder su clase», como abre.
    await fotoCon(page, info, RUTA, 'politicas-cancelar', async () => {
      await cancelar.click();
      await expect(hoja.getByText('Como está hoy')).toBeVisible();
    });
    // Sin internet: no llega.
    await fotoCon(
      page,
      info,
      RUTA,
      'politicas-numero-error',
      async (pc) => {
        await abrirLlegar(pc);
        await hoja.getByRole('button', { name: 'Menos' }).click();
        await page.context().setOffline(true);
        await hoja.getByRole('button', { name: 'Guardar: 5 min antes' }).click();
        await expect(hoja.getByRole('alert')).toHaveText('No se pudo guardar. Revisa tu internet y vuelve a intentar.');
      },
      () => page.context().setOffline(false),
    );
    await fotoCon(page, info, RUTA, 'politicas-metas', async (pc) => {
      if (!pc) await page.getByRole('button', { name: 'Tu camino', exact: true }).click();
      await page.getByRole('main').getByRole('button', { name: /^Las metas que se festejan/ }).click();
      await hoja.getByRole('button', { name: '5', exact: true }).click();
    });
  });

  // La hoja con su renglón de apoyo «Le llega a su celular, no por correo.» (acceso, página 4, `pavpol-*`), sin mover el número.
  test('políticas: «Recordarle su clase» (página 4)', async ({ page }, info) => {
    const hoja = page.getByRole('dialog');
    await fotoCon(page, info, RUTA, 'politicas-recordatorio', async (pc) => {
      if (!pc) await page.getByRole('button', { name: 'Avisos a la alumna', exact: true }).click();
      await page.getByRole('main').getByRole('button', { name: /^Recordarle su clase/ }).click();
      await expect(hoja.getByText('Le llega a su celular, no por correo.')).toBeVisible();
    });
  });

  test('políticas: «Para seguimiento», «Su paquete vence» y las metas (grupo F)', async ({ page }, info) => {
    const hoja = page.getByRole('dialog');
    const main = page.getByRole('main');
    const seguimiento = async (pc: boolean) => {
      if (!pc) await page.getByRole('button', { name: 'Para seguimiento', exact: true }).click();
      await main.getByRole('button', { name: /^Nuevas/ }).scrollIntoViewIfNeeded();
    };
    await fotoCon(page, info, RUTA, 'politicas-seguimiento', seguimiento, undefined, true);
    for (const [nombre, regla] of [['politicas-sin-venir', 'Sin venir'], ['politicas-nuevas', 'Nuevas'], ['politicas-renovacion', 'Renovación']] as const) {
      await fotoCon(page, info, RUTA, nombre, async (pc) => {
        await seguimiento(pc);
        await main.getByRole('button', { name: new RegExp(`^${regla}`) }).click();
        await hoja.getByRole('button', { name: 'Más' }).click();
        await expect(hoja.getByRole('button', { name: /^Guardar: / })).toBeVisible();
      }, undefined, true);
    }
    await fotoCon(page, info, RUTA, 'politicas-vence', async (pc) => {
      if (!pc) await page.getByRole('button', { name: 'Avisos a la alumna', exact: true }).click();
      await main.getByRole('button', { name: /^Avisarle que su paquete vence/ }).click();
      await hoja.getByRole('button', { name: 'Más' }).click();
      await expect(hoja.getByRole('button', { name: /^Guardar: / })).toBeVisible();
    }, undefined, true);
    const metas = async (pc: boolean, quitar: readonly string[]) => {
      if (!pc) await page.getByRole('button', { name: 'Tu camino', exact: true }).click();
      await main.getByRole('button', { name: /^Las metas que se festejan/ }).click();
      for (const m of quitar) await hoja.getByRole('button', { name: m, exact: true }).click();
      await page.mouse.move(0, 0); // sin el ratón encima: en computadora la píldora se pintaría en arena
    };
    await fotoCon(page, info, RUTA, 'politicas-metas-una', (pc) => metas(pc, ['10', '25', '50', '75', '100']), undefined, true);
    await fotoCon(page, info, RUTA, 'politicas-metas-ninguna', (pc) => metas(pc, ['1', '10', '25', '50', '75', '100']), undefined, true);
  });

  test('políticas: «¿Desde cuándo vale?» (grupo F)', async ({ page }, info) => {
    test.setTimeout(900_000);
    const hoja = page.getByRole('dialog');
    const { trato } = await fingir(page);
    const subir = async () => {
      await page.getByRole('main').getByRole('button', { name: /^Cancela sin perder su clase/ }).click();
      await hoja.getByRole('button', { name: 'Más' }).click();
      await hoja.getByRole('button', { name: 'Más' }).click();
      await expect(hoja.getByRole('button', { name: 'Seguir: hasta 8 horas antes' })).toBeVisible();
    };
    const paso2 = async (reservas: number, alumnas: number, otra = false) => {
      trato.previa = { tipo: 'previa', reservas, alumnas };
      await subir();
      await hoja.getByRole('button', { name: 'Seguir: hasta 8 horas antes' }).click();
      if (otra) await hoja.getByRole('group', { name: 'Desde cuándo' }).getByRole('button').nth(1).click();
      await expect(hoja.getByRole('status')).toHaveCount(0); // ya llegaron los números
    };
    const pasa = async () => {
      trato.previa = { tipo: 'pasa' };
      trato.cambiar = { tipo: 'pasa' };
    };
    await fotoCon(page, info, RUTA, 'politicas-desde-numero', subir, undefined, true);
    await fotoCon(page, info, RUTA, 'politicas-desde', () => paso2(0, 0), undefined, true);
    await fotoCon(page, info, RUTA, 'politicas-desde-otra', () => paso2(0, 0, true), undefined, true);
    await fotoCon(page, info, RUTA, 'politicas-desde-reservas', () => paso2(12, 9), undefined, true);
    await fotoCon(page, info, RUTA, 'politicas-desde-una', () => paso2(1, 1, true), undefined, true);
    await fotoCon(page, info, RUTA, 'politicas-desde-cargando', async () => {
      trato.previa = { tipo: 'detiene' };
      await subir();
      await hoja.getByRole('button', { name: 'Seguir: hasta 8 horas antes' }).click();
      await expect(hoja.getByRole('status')).toHaveText('Cargando…');
    }, pasa, true);
    await fotoCon(page, info, RUTA, 'politicas-desde-no-cargo', async () => {
      await subir();
      await page.context().setOffline(true);
      await hoja.getByRole('button', { name: 'Seguir: hasta 8 horas antes' }).click();
      await expect(hoja.getByRole('alert')).toHaveText('No se pudo cargar. Revisa tu internet y vuelve a intentar.');
    }, () => page.context().setOffline(false), true);
    await fotoCon(page, info, RUTA, 'politicas-desde-guardando', async () => {
      await paso2(12, 9);
      trato.cambiar = { tipo: 'detiene' };
      await hoja.getByRole('button', { name: 'Guardar, desde hoy' }).click();
      await expect(hoja.getByRole('button', { name: 'Guardando…' })).toBeVisible();
    }, pasa, true);
    await fotoCon(page, info, RUTA, 'politicas-desde-error', async () => {
      await paso2(12, 9);
      await page.context().setOffline(true);
      await hoja.getByRole('button', { name: 'Guardar, desde hoy' }).click();
      await expect(hoja.getByRole('alert')).toHaveText('No se pudo guardar. Revisa tu internet y vuelve a intentar.');
    }, async () => {
      await page.context().setOffline(false);
      pasa();
    }, true);
  });

  test('políticas: «Ya quedó guardado» (grupo F)', async ({ page }, info) => {
    test.setTimeout(900_000);
    const hoja = page.getByRole('dialog');
    const { trato } = await fingir(page);
    const RUTA_T = `${RUTA}?terminos=1`;
    /** Sube a 8 horas, elige la fecha de dentro de una semana y guarda (la respuesta, inventada: nada se guarda). */
    const guardar = async (aviso: null | { tipo: 'cambia'; alumnas: number }, enTextos: unknown[]) => {
      trato.previa = { tipo: 'previa', reservas: 0, alumnas: 0 };
      trato.cambiar = { tipo: 'contesta', data: guardada(aviso, enTextos) };
      trato.avisar = { tipo: 'pasa' };
      await page.getByRole('main').getByRole('button', { name: /^Cancela sin perder su clase/ }).click();
      await hoja.getByRole('button', { name: 'Más' }).click();
      await hoja.getByRole('button', { name: 'Más' }).click();
      await hoja.getByRole('button', { name: 'Seguir: hasta 8 horas antes' }).click();
      await hoja.getByRole('group', { name: 'Desde cuándo' }).getByRole('button').nth(1).click();
      await expect(hoja.getByRole('status')).toHaveCount(0);
      await hoja.getByRole('button', { name: /^Guardar, desde el / }).click();
    };
    const doce = { tipo: 'cambia' as const, alumnas: 12 };
    const avisoListo = () => expect(hoja).toHaveAccessibleName('Ya quedó guardado');
    await fotoCon(page, info, RUTA_T, 'politicas-guardado', async () => {
      await guardar(doce, ENTEXTOS);
      await avisoListo();
    }, undefined, true);
    await fotoCon(page, info, RUTA_T, 'politicas-guardado-una', async () => {
      await guardar({ tipo: 'cambia', alumnas: 1 }, ENTEXTOS);
      await expect(hoja.getByRole('button', { name: 'Avisarle a la alumna' })).toBeVisible();
    }, undefined, true);
    await fotoCon(page, info, RUTA_T, 'politicas-guardado-no-aviso', async () => {
      await guardar(doce, ENTEXTOS);
      await avisoListo(); // la respuesta ya llegó: sin internet antes, se quedaría en «Guardando…»
      await page.context().setOffline(true);
      await hoja.getByRole('button', { name: 'Avisar a las 12 alumnas' }).click();
      await expect(hoja.getByRole('alert')).toHaveText('No se pudo avisar. Revisa tu internet y vuelve a intentar.');
    }, () => page.context().setOffline(false), true);
    await fotoCon(page, info, RUTA, 'politicas-guardado-avisadas', async () => {
      await guardar(doce, []);
      trato.avisar = { tipo: 'contesta', data: { avisadas: 12 } };
      await hoja.getByRole('button', { name: 'Avisar a las 12 alumnas' }).click();
      await expect(page.getByText('Listo. Les avisamos a 12 alumnas.')).toBeVisible();
      await expect(hoja).toBeHidden();
    });
    await fotoCon(page, info, RUTA_T, 'politicas-terminos', async () => {
      await guardar(null, ENTEXTOS);
      await expect(hoja).toHaveAccessibleName('Los Términos dicen otra cosa');
    }, undefined, true);
    await fotoCon(page, info, RUTA_T, 'politicas-terminos-avisadas', async () => {
      await guardar(doce, ENTEXTOS);
      trato.avisar = { tipo: 'contesta', data: { avisadas: 12 } };
      await hoja.getByRole('button', { name: 'Avisar a las 12 alumnas' }).click();
      await expect(hoja).toHaveAccessibleName('Los Términos dicen otra cosa');
      await expect(page.getByText('Listo. Les avisamos a 12 alumnas.')).toBeVisible();
    }, undefined, true);
    await fotoCon(page, info, RUTA, 'politicas-guardado-listo', async () => {
      await guardar(null, []);
      await expect(page.getByText(/^Listo\. Cancela sin perder su clase: hasta 8 horas antes desde el /)).toBeVisible();
      await expect(hoja).toBeHidden();
    }, undefined, true);
    await fotoCon(page, info, RUTA_T, 'politicas-guardado-avisando', async () => {
      await guardar(doce, ENTEXTOS);
      trato.avisar = { tipo: 'detiene' };
      await hoja.getByRole('button', { name: 'Avisar a las 12 alumnas' }).click();
      await expect(hoja.getByRole('button', { name: 'Avisando…' })).toBeVisible();
    }, undefined, true);
  });

  test('políticas: el cambio guardado para otro día (grupo F)', async ({ page }, info) => {
    test.setTimeout(900_000);
    const hoja = page.getByRole('dialog');
    const { trato } = await fingir(page);
    const RUTA_P = `${RUTA}?programado=${masDias(7)}`;
    const cancelar = page.getByRole('main').getByRole('button', { name: /^Cancela sin perder su clase/ });
    const abrir = async () => {
      await expect(cancelar).toContainText('Cambia a 8 horas el ');
      await cancelar.click();
      await expect(hoja.getByRole('button', { name: /^Quitar el cambio del / })).toBeVisible();
    };
    await fotoCon(page, info, RUTA_P, 'politicas-cambio', () => expect(cancelar).toContainText('Cambia a 8 horas el '), undefined, true);
    await fotoCon(page, info, RUTA_P, 'politicas-cambio-hoja', abrir, undefined, true);
    await fotoCon(page, info, RUTA_P, 'politicas-cambio-quitando', async () => {
      await abrir();
      trato.cambiar = { tipo: 'detiene' };
      await hoja.getByRole('button', { name: /^Quitar el cambio del / }).click();
      await expect(hoja.getByRole('button', { name: 'Quitando el cambio…' })).toBeDisabled();
    }, async () => void (trato.cambiar = { tipo: 'pasa' }), true);
    await fotoCon(page, info, RUTA_P, 'politicas-cambio-no-quito', async () => {
      await abrir();
      await page.context().setOffline(true);
      await hoja.getByRole('button', { name: /^Quitar el cambio del / }).click();
      await expect(hoja.getByRole('alert')).toHaveText('No se pudo quitar. Revisa tu internet y vuelve a intentar.');
    }, () => page.context().setOffline(false), true);
    // Quitar un cambio que no está en la base no escribe nada: el servidor contesta «ya estaba así».
    await fotoCon(page, info, RUTA_P, 'politicas-cambio-listo', async () => {
      await abrir();
      await hoja.getByRole('button', { name: /^Quitar el cambio del / }).click();
      await expect(page.getByText(/^Listo\. Ya no cambia el /)).toBeVisible();
      await expect(hoja).toBeHidden();
    });
    await fotoCon(page, info, RUTA_P, 'politicas-cambio-avisar', async () => {
      await abrir();
      trato.cambiar = { tipo: 'contesta', data: { ...guardada({ tipo: 'yaNoCambia', alumnas: 12 }, []), regla: { ...guardada(null, []).regla, programado: null } } };
      await hoja.getByRole('button', { name: /^Quitar el cambio del / }).click();
      await expect(hoja).toHaveAccessibleName(/^Ya no cambia el /);
    }, async () => {
      trato.cambiar = { tipo: 'pasa' };
      trato.previa = { tipo: 'pasa' };
    }, true);
  });
});

test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });

  test('políticas, solo para ver', async ({ page }, info) => {
    await fotoCon(page, info, RUTA, 'politicas-recepcion');
  });
});

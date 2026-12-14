import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, sinReloj } from './capturas-comun';
import { COACH, DUENA, visit } from './helpers';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_AJUSTES, 'Solo con CAPTURAS=1 y CAPTURAS_AJUSTES=1 (datos de Ajustes).');
test.setTimeout(300_000);

const RUTA = '/panel/ajustes/textos';
const DOC = `${RUTA}/terminos`;
const SALIDA = 'fidelidad/ajustes';
const ALTO: Record<number, number> = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390, 768] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);

/**
 * Textos legales (C6), junto al dibujo `legal` del bloque 3. Cada ancho: la página, lo que la abre, la foto y lo que la deja
 * como estaba. A 1024 el menú nace abierto (D-46) y va además con la letra «Más grande». No guarda nada: «Listo» no se
 * fotografía aquí (guardar los Términos les pide aceptarlos a las alumnas de las otras pruebas).
 */
async function fotoCon(page: Page, info: TestInfo, ruta: string, nombre: string, abrir: (ancho: number) => Promise<void> = async () => {}, despues?: () => Promise<void>) {
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, ruta);
    await abrir(ancho);
    await sinReloj(page);
    await quieta(page);
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, { fullPage: true });
    if (ancho === 1024) {
      await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
      await quieta(page);
      await fotoFija(page, `${SALIDA}/${ancho}/${nombre}-mas-grande.png`, { fullPage: true });
    }
    if (despues) await despues();
  }
}

/** Un cambio en la sección 2, como el dibujo («6 horas» → «8 horas»). */
async function cambiar(page: Page) {
  const caja = page.getByRole('textbox', { name: 'Texto', exact: true });
  await caja.focus();
  // Elige el «6» del primer renglón y escribe encima.
  await caja.evaluate((el) => {
    const t = el.firstElementChild!.firstChild as Text;
    const i = t.data.indexOf('6 horas');
    const r = document.createRange();
    r.setStart(t, i);
    r.setEnd(t, i + 1);
    const s = window.getSelection()!;
    s.removeAllRanges();
    s.addRange(r);
  });
  await page.keyboard.type('8');
  await expect(page.getByRole('button', { name: 'Guardar los cambios' })).toBeEnabled();
  await page.mouse.move(0, 0);
}

async function abrirHoja(page: Page, fondo: boolean) {
  await cambiar(page);
  await page.getByRole('button', { name: 'Guardar los cambios' }).click();
  const hoja = page.getByRole('dialog', { name: '¿Qué tanto cambió?' });
  await expect(hoja).toBeVisible();
  if (fondo) await hoja.getByRole('radio', { name: /Es un cambio de fondo/ }).click();
  await page.mouse.move(0, 0);
}

test.use({ storageState: DUENA });

test('textos legales', async ({ page }, info) => {
  await fotoCon(page, info, RUTA, 'textos-lista');
  await fotoCon(page, info, `${RUTA}?fallar=textos`, 'textos-nocarga');
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await page.goto(`${RUTA}?lento=textos`, { waitUntil: 'commit' });
    await expect(page.getByRole('status').filter({ hasText: 'Cargando…' })).toHaveCount(1);
    await fotoFija(page, `${SALIDA}/${ancho}/textos-carga.png`);
    await expect(page.getByRole('link', { name: /Términos y condiciones/ })).toBeVisible({ timeout: 15_000 });
  }
  await fotoCon(page, info, DOC, 'textos-doc');
  // La sección abierta sin cambios: «Cambia algo primero», apagado.
  await fotoCon(page, info, `${DOC}?seccion=2`, 'textos-sin-cambios', async () => {
    await expect(page.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
    await page.mouse.move(0, 0);
  });
  await fotoCon(page, info, `${DOC}?seccion=2`, 'textos-editar', async () => cambiar(page));
  await fotoCon(page, info, `${DOC}?seccion=2`, 'textos-corr', async () => abrirHoja(page, false), async () => void (await page.keyboard.press('Escape')));
  await fotoCon(page, info, `${DOC}?seccion=2`, 'textos-fondo', async () => abrirHoja(page, true), async () => void (await page.keyboard.press('Escape')));
  await fotoCon(page, info, `${DOC}?seccion=9`, 'textos-contacto');
  // Guardando y el error: la acción se retrasa y se corta (no se guarda nada).
  let soltar: () => void = () => {};
  await fotoCon(
    page,
    info,
    `${DOC}?seccion=2`,
    'textos-guardando',
    async () => {
      await cambiar(page);
      await page.route(`**${DOC}*`, async (route) => {
        if (route.request().method() !== 'POST') return route.continue();
        await new Promise<void>((listo) => (soltar = listo));
        await route.abort().catch(() => {});
      });
      await page.getByRole('button', { name: 'Guardar los cambios' }).click();
      await page.getByRole('dialog', { name: '¿Qué tanto cambió?' }).getByRole('button', { name: 'Guardar sin pedirles nada' }).click();
      await expect(page.getByRole('button', { name: 'Guardando…' })).toBeVisible();
      await page.mouse.move(0, 0);
    },
    async () => {
      soltar();
      await page.unrouteAll({ behavior: 'ignoreErrors' });
    },
  );
  await fotoCon(
    page,
    info,
    `${DOC}?seccion=2`,
    'textos-error',
    async () => {
      await cambiar(page);
      await page.context().setOffline(true);
      await page.getByRole('button', { name: 'Guardar los cambios' }).click();
      await page.getByRole('dialog', { name: '¿Qué tanto cambió?' }).getByRole('button', { name: 'Guardar sin pedirles nada' }).click();
      await expect(page.getByRole('main').getByRole('alert')).toHaveText('No se pudo guardar. Revisa tu internet y vuelve a intentar.');
      await page.mouse.move(0, 0);
    },
    () => page.context().setOffline(false),
  );
});

/**
 * «Listo» al guardar (`legal-listo-cel` y `legal-listo-pc` del dibujo), en sus dos textos. No guarda nada de verdad: la acción
 * sale con el texto de antes (el «8» que se escribió vuelve a «6»), y el servidor contesta «sin cambio» (`cambio: false`,
 * también en el de fondo, porque el texto es el de su último cambio de fondo): la pantalla enseña su «Listo» igual y las
 * alumnas de las otras pruebas no se enteran.
 */
test('textos legales: Listo al guardar', async ({ page }, info) => {
  const igual = async (route: import('@playwright/test').Route) => {
    const req = route.request();
    const cuerpo = req.postData() ?? '';
    if (req.method() !== 'POST' || !cuerpo.includes('8 horas')) return route.continue();
    expect(cuerpo.split('8 horas').length - 1, 'el «8 horas» que se escribió, una sola vez en lo que se manda').toBe(1);
    await route.continue({ postData: cuerpo.replace('8 horas', '6 horas') });
  };
  for (const [nombre, fondo, texto] of [
    ['textos-listo-correccion', false, 'Listo. Los Términos ya están al día.'],
    ['textos-listo-fondo', true, 'Listo. Se les pedirá aceptarlos al entrar.'],
  ] as const) {
    await fotoCon(
      page,
      info,
      `${DOC}?seccion=2`,
      nombre,
      async () => {
        await cambiar(page);
        await page.route(`**${DOC}*`, igual);
        await page.getByRole('button', { name: 'Guardar los cambios' }).click();
        const hoja = page.getByRole('dialog', { name: '¿Qué tanto cambió?' });
        if (fondo) await hoja.getByRole('radio', { name: /Es un cambio de fondo/ }).click();
        await hoja.getByRole('button', { name: fondo ? 'Guardar y pedirles que acepten' : 'Guardar sin pedirles nada' }).click();
        await expect(page.getByText(texto)).toBeVisible();
        await page.mouse.move(0, 0);
      },
      async () => void (await page.unrouteAll({ behavior: 'ignoreErrors' })),
    );
  }
  // Nada cambió de verdad: el texto sigue siendo el de antes (la prueba de «Cambia algo primero» lo da por hecho).
  await visit(page, `${DOC}?seccion=2`);
  await expect(page.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
});

test.describe('sin el permiso', () => {
  test.use({ storageState: COACH });
  // La coach entra a Textos legales por la dirección: lo que ve en vez de la lista.
  test('textos legales, la coach', async ({ page }, info) => {
    await fotoCon(page, info, RUTA, 'textos-sin-acceso', async () => {
      await expect(page.getByRole('link', { name: /Términos y condiciones/ })).toHaveCount(0);
      await page.mouse.move(0, 0);
    });
  });
});

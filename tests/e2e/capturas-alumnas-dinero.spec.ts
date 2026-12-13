import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, ratonAfuera, sinReloj } from './capturas-comun';
import { DUENA, RECEPCION, datosAlumnas, visit } from './helpers';

// Los casos de dinero 12 a 16 (dibujo aprobado el 2026-12-12; el 11 está en `capturas-clases-reservar.spec.ts`), junto a sus
// tarjetas del dibujo. Solo el 15 y el 16 guardan, cada uno con su alumna (Karen y Ximena, nadie más las usa): el 15 le vende un
// 12 con la respuesta perdida; el 16 le quita una clase desde otra hoja y, al final, la hoja ya al día se la regresa.
test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_ALUMNAS, 'Solo con CAPTURAS=1 y CAPTURAS_ALUMNAS=1 (datos de Alumnas).');
test.setTimeout(300_000);
const SALIDA = 'fidelidad/alumnas';
const ALTO: Record<number, number> = { 390: 844, 768: 1024, 1280: 800 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390] : info.project.name === 'computadora' ? [768, 1280] : []);
const hoja = (p: Page) => p.getByRole('dialog');
const enUnAno = (hoy: string, dias: number) => {
  const d = new Date(`${hoy}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};

/** A cada ancho: la ficha, la hoja (`abrir`), el estado (`hasta`) y la foto. */
async function foto(page: Page, info: TestInfo, studentId: string, nombre: string, abrir: (p: Page) => Promise<void>, hasta: (p: Page) => Promise<void> = async () => {}, despues?: (p: Page) => Promise<void>) {
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, `/panel/alumnas?alumna=${studentId}`);
    await abrir(page);
    await expect(hoja(page)).toBeVisible();
    await hasta(page);
    await ratonAfuera(page);
    await sinReloj(page);
    await quieta(page);
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`);
    if (despues) await despues(page);
  }
}
const ajustar = (p: Page) => p.locator('[data-vista="ficha"]').getByRole('button', { name: 'Ajustar', exact: true }).click();
const devolver = (bookingId: string) => async (p: Page) => {
  await p.locator('[data-vista="ficha"]').getByRole('button', { name: /^Sus clases/ }).click(); // empieza cerrada
  await p.locator(`[data-booking="${bookingId}"]`).getByRole('button', { name: 'Devolver' }).click();
};

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });

  test('12 · devolver el último día del paquete: «dale días»', async ({ page }, info) => {
    const d = datosAlumnas().dinero.venceHoy;
    await foto(page, info, d.studentId, 'dinero-12-gerencia', devolver(d.bookingId), async (p) => {
      await expect(hoja(p).getByText('Su paquete vence hoy: dale días.')).toBeVisible();
      await hoja(p).getByRole('radio', { name: '15 días' }).click();
      await hoja(p).getByRole('radio', { name: 'Se enfermó' }).click();
      await expect(hoja(p).getByRole('button', { name: 'Devolvérsela, con 15 días' })).toBeEnabled();
    });
  });

  test('13 · con otro paquete en fila, dejar este en 0 o vencido', async ({ page }, info) => {
    const s = datosAlumnas().ficha.completa;
    await foto(page, info, s.id, 'dinero-13-cero', ajustar, async (p) => {
      const menos = hoja(p).getByRole('button', { name: 'Quitarle una clase' });
      while (await menos.isEnabled()) await menos.click();
      await expect(hoja(p).getByText(/^Con 0 clases, este se acaba y empieza el de \d+\.$/)).toBeVisible();
      await hoja(p).getByRole('radio', { name: 'Corrección' }).click();
    });
    const { hoy } = datosAlumnas();
    await foto(page, info, s.id, 'dinero-13-fecha', ajustar, async (p) => {
      await hoja(p).getByLabel('Cuándo vence').fill(enUnAno(hoy, -1));
      await expect(hoja(p).getByText(/^Con esa fecha, este se vence y empieza el de \d+\.$/)).toBeVisible();
      await hoja(p).getByRole('radio', { name: 'Corrección' }).click();
    });
  });

  test('14 · la fecha: el año si no es este, y el tope de un año', async ({ page }, info) => {
    const { ajustar: a, hoy } = datosAlumnas();
    const ano = Number(hoy.slice(0, 4));
    // Del año que sigue y a menos de un año de hoy.
    const otroAno = [`${ano + 1}-01-15`, enUnAno(hoy, 360)].sort()[0];
    await foto(page, info, a.studentId, 'dinero-14-ano', ajustar, async (p) => {
      await hoja(p).getByLabel('Cuándo vence').fill(otroAno);
      await hoja(p).getByLabel('Cuándo vence').blur();
      await expect(hoja(p).getByRole('button', { name: new RegExp(` ${ano + 1}\\. Elegir otra fecha$`) })).toBeVisible();
      await hoja(p).getByRole('radio', { name: 'Salud o viaje' }).click();
    });
    await foto(page, info, a.studentId, 'dinero-14-tope', ajustar, async (p) => {
      await hoja(p).getByLabel('Cuándo vence').fill(enUnAno(hoy, 500));
      await hoja(p).getByLabel('Cuándo vence').blur();
      await expect(hoja(p).getByRole('alert')).toHaveText(/^Lo más lejos que puede vencer es el .+, a un año de hoy\.$/);
      await hoja(p).getByRole('radio', { name: 'Salud o viaje' }).click();
      await expect(hoja(p).getByRole('button', { name: 'Cambia la fecha' })).toBeDisabled();
    });
  });

  test('16 · su paquete cambió con la hoja abierta: se pone al día sola', async ({ page, browser }, info) => {
    const x = datosAlumnas().dinero.cambio;
    const otra = await browser.newPage({ storageState: DUENA });
    try {
      await foto(page, info, x.studentId, 'dinero-16', ajustar, async (p) => {
        // Esta hoja quiere dejarle una más (4); mientras, otra hoja le quita una (le quedan 2).
        await hoja(p).getByRole('button', { name: 'Darle una clase más' }).click();
        await hoja(p).getByRole('radio', { name: 'Corrección' }).click();
        await visit(otra, `/panel/alumnas?alumna=${x.studentId}`);
        await ajustar(otra);
        await hoja(otra).getByRole('button', { name: 'Quitarle una clase' }).click();
        await hoja(otra).getByRole('radio', { name: 'Corrección' }).click();
        await hoja(otra).getByRole('button', { name: /^Dejarle / }).click();
        await expect(hoja(otra)).toBeHidden();
        await hoja(p).getByRole('button', { name: /^Dejarle 4 clases/ }).click();
        await expect(hoja(p).getByRole('alert')).toHaveText('Su paquete cambió mientras lo ajustabas. Ya está al día: revisa y vuelve a guardar.');
        await expect(hoja(p).getByText(`clases · al abrir tenía ${x.quedan}`)).toBeVisible();
        await expect(hoja(p).getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
        await expect(hoja(p).getByRole('radio', { name: 'Corrección' })).toBeChecked();
      }, async (p) => {
        // Se la regresa desde la hoja ya al día (y queda como estaba para el siguiente ancho).
        await hoja(p).getByRole('button', { name: 'Darle una clase más' }).click();
        await hoja(p).getByRole('button', { name: new RegExp(`^Dejarle ${x.quedan} clases`) }).click();
        await expect(hoja(p)).toBeHidden();
      });
    } finally {
      await otra.close();
    }
  });
});

test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });

  test('12 · devolver el último día del paquete: «pídele a Gerencia»', async ({ page }, info) => {
    const d = datosAlumnas().dinero.venceHoy;
    await foto(page, info, d.studentId, 'dinero-12-recepcion', devolver(d.bookingId), async (p) => {
      await expect(hoja(p).getByRole('heading', { name: `El paquete de ${d.nombre} vence hoy` })).toBeVisible();
      await expect(hoja(p).getByText('Pídele a Gerencia que se la devuelva con más días.')).toBeVisible();
    });
  });

  test('15 · cambió la forma de pago y la venta ya estaba guardada', async ({ page }, info) => {
    // Una alumna por proyecto (los dos pueden correr a la vez): cada venta suma uno a su fila.
    const { otraForma, otraFormaPc } = datosAlumnas().dinero;
    const k = info.project.name === 'telefono' ? otraForma : otraFormaPc;
    const forma = (h: Locator, n: string) => h.getByRole('group', { name: 'Cómo paga' }).getByRole('button', { name: new RegExp(`^${n}`) });
    await foto(
      page,
      info,
      k.id,
      'dinero-15',
      (p) => p.getByRole('button', { name: 'Vender paquete' }).click(),
      async (p) => {
        const h = hoja(p);
        await h.getByRole('radio', { name: /^12 clases/ }).click();
        await h.getByRole('button', { name: 'Seguir: cómo paga' }).click();
        await forma(h, 'Efectivo').click();
        // La primera llega al servidor y su respuesta se pierde.
        let cortada = false;
        await p.route('**/*', async (route) => {
          const r = route.request();
          if (!cortada && r.method() === 'POST' && (r.postData() ?? '').includes('"ventaId"')) {
            cortada = true;
            await route.fetch();
            return route.abort('internetdisconnected');
          }
          await route.continue();
        });
        await h.getByRole('button', { name: /^Ya pagó / }).click();
        await expect(h.getByRole('alert')).toBeVisible();
        await p.unrouteAll({ behavior: 'ignoreErrors' });
        // Cambia a tarjeta: tocar es prender o apagar, así que se apaga el efectivo y se prende la tarjeta.
        await forma(h, 'Efectivo').click();
        await forma(h, 'Tarjeta').click();
        await h.getByRole('button', { name: /^Ya pagó / }).click();
        await expect(h.getByRole('heading', { name: 'Quedó guardada en efectivo' })).toBeVisible();
        await expect(h.getByText('El cambio a tarjeta no se guardó. Si pagó así, avísale a Gerencia.')).toBeVisible();
      },
    );
  });
});

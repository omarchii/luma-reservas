import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, ratonAfuera, sinReloj } from './capturas-comun';
import { DUENA, RECEPCION, datosAlumnas, visit } from './helpers';

// Los casos de dinero 12 a 16 (dibujo aprobado el 2026-12-12; el 11 está en `capturas-clases-reservar.spec.ts`), junto a sus
// tarjetas del dibujo, a 390, 768, 1024, 1280 y 1440. Solo el 15 y el 16 guardan, con alumnas que nadie más usa, una por proyecto
// (celular y computadora corren a la vez): el 15 le vende un 12 con la respuesta perdida, una sola vez por alumna (las fotos
// de la computadora cambian el ancho con la hoja abierta); el 16 le quita una clase (o le corre la fecha) desde otra hoja y, al
// final, la hoja ya al día lo regresa.
test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_ALUMNAS, 'Solo con CAPTURAS=1 y CAPTURAS_ALUMNAS=1 (datos de Alumnas).');
test.setTimeout(300_000);
const SALIDA = 'fidelidad/alumnas';
const ALTO: Record<number, number> = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390] : info.project.name === 'computadora' ? [768, 1024, 1280, 1440] : []);
const hoja = (p: Page) => p.getByRole('dialog');
const enUnAno = (hoy: string, dias: number) => {
  const d = new Date(`${hoy}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};
/** El renglón de la caja de la fecha cuando cambió con la hoja abierta (caso 16, opción A, aprobada el 2026-12-13). */
const AL_ABRIR_VENCIA = /^al abrir vencía el \d{1,2} [a-z]{3}$/;
const deProyecto = <T,>(info: TestInfo, tel: T, pc: T) => (info.project.name === 'telefono' ? tel : pc);

async function disparar(page: Page, path: string) {
  await ratonAfuera(page);
  await sinReloj(page);
  await quieta(page);
  await fotoFija(page, path);
}

/** A cada ancho: la ficha, la hoja (`abrir`), el estado (`hasta`) y la foto. */
async function foto(page: Page, info: TestInfo, studentId: string, nombre: string, abrir: (p: Page) => Promise<void>, hasta: (p: Page) => Promise<void> = async () => {}, despues?: (p: Page) => Promise<void>) {
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, `/panel/alumnas?alumna=${studentId}`);
    await abrir(page);
    await expect(hoja(page)).toBeVisible();
    await hasta(page);
    await disparar(page, `${SALIDA}/${ancho}/${nombre}.png`);
    if (despues) await despues(page);
  }
}

/**
 * Lo que guarda una vez (el 15): llega al estado en el primer ancho del proyecto y, con la hoja abierta, cambia el ancho para
 * las demás fotos. Así cada alumna compra una sola vez y la ficha de atrás sale igual en todos los anchos.
 */
async function fotoUnaVez(page: Page, info: TestInfo, studentId: string, nombre: string, abrir: (p: Page) => Promise<void>, hasta: (p: Page) => Promise<void>) {
  const [primero, ...demas] = anchosDe(info);
  await page.setViewportSize({ width: primero, height: ALTO[primero] });
  await visit(page, `/panel/alumnas?alumna=${studentId}`);
  await abrir(page);
  await expect(hoja(page)).toBeVisible();
  await hasta(page);
  await disparar(page, `${SALIDA}/${primero}/${nombre}.png`);
  for (const ancho of demas) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await disparar(page, `${SALIDA}/${ancho}/${nombre}.png`);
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
    // Como abre: sin días ni motivo, el botón apagado dice qué falta.
    await foto(page, info, d.studentId, 'dinero-12-gerencia-abre', devolver(d.bookingId), async (p) => {
      await expect(hoja(p).getByText('Su paquete vence hoy: dale días.')).toBeVisible();
      await expect(hoja(p).getByRole('button', { name: 'Elige el motivo' })).toBeDisabled();
    });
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
    // Una fecha de este año: sola, sin el año (opción B). Del día que sigue al 31 de diciembre; si hoy ya es el 31, no hay.
    const esteAno = [enUnAno(hoy, 10), `${ano}-12-31`].filter((f) => f.startsWith(`${ano}-`) && f > hoy).sort()[0];
    if (esteAno) {
      await foto(page, info, a.studentId, 'dinero-14-este-ano', ajustar, async (p) => {
        await hoja(p).getByLabel('Cuándo vence').fill(esteAno);
        await hoja(p).getByLabel('Cuándo vence').blur();
        await expect(hoja(p).getByRole('button', { name: /^Vence el \d+ [a-z]+\. Elegir otra fecha$/ })).toBeVisible();
        await hoja(p).getByRole('radio', { name: 'Salud o viaje' }).click();
      });
    }
    await foto(page, info, a.studentId, 'dinero-14-tope', ajustar, async (p) => {
      await hoja(p).getByLabel('Cuándo vence').fill(enUnAno(hoy, 500));
      await hoja(p).getByLabel('Cuándo vence').blur();
      await expect(hoja(p).getByRole('alert')).toHaveText(/^Lo más lejos que puede vencer es el .+, a un año de hoy\.$/);
      await hoja(p).getByRole('radio', { name: 'Salud o viaje' }).click();
      await expect(hoja(p).getByRole('button', { name: 'Cambia la fecha' })).toBeDisabled();
    });
  });

  test('16 · su paquete cambió con la hoja abierta: se pone al día sola', async ({ page, browser }, info) => {
    // Una alumna por proyecto: los dos corren a la vez y cada uno la cambia desde otra hoja.
    const { cambio, cambioPc } = datosAlumnas().dinero;
    const x = deProyecto(info, cambio, cambioPc);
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
        // Trae «No, dejarlo así»: sin ✕ (D-67).
        await expect(hoja(p).getByRole('button', { name: 'Cerrar' })).toHaveCount(0);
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

  test('16 · solo le cambiaron la fecha con la hoja abierta', async ({ page, browser }, info) => {
    const { soloFecha, soloFechaPc } = datosAlumnas().dinero;
    const x = deProyecto(info, soloFecha, soloFechaPc);
    const otra = await browser.newPage({ storageState: DUENA });
    let antes = '';
    try {
      await foto(page, info, x.studentId, 'dinero-16-fecha', ajustar, async (p) => {
        // Esta hoja quiere dejarle una más (4); mientras, otra hoja le corre la fecha 7 días (las clases no cambian).
        await hoja(p).getByRole('button', { name: 'Darle una clase más' }).click();
        await hoja(p).getByRole('radio', { name: 'Corrección' }).click();
        await visit(otra, `/panel/alumnas?alumna=${x.studentId}`);
        await ajustar(otra);
        antes = await hoja(otra).getByLabel('Cuándo vence').inputValue();
        await hoja(otra).getByLabel('Cuándo vence').fill(enUnAno(antes, 7));
        await hoja(otra).getByRole('radio', { name: 'Corrección' }).click();
        await hoja(otra).getByRole('button', { name: new RegExp(`^Dejarle ${x.quedan} clases`) }).click();
        await expect(hoja(otra)).toBeHidden();
        await hoja(p).getByRole('button', { name: /^Dejarle 4 clases/ }).click();
        await expect(hoja(p).getByRole('alert')).toHaveText('Su paquete cambió mientras lo ajustabas. Ya está al día: revisa y vuelve a guardar.');
        await expect(hoja(p).getByText('clases · sin cambio')).toBeVisible();
        await expect(hoja(p).getByText(AL_ABRIR_VENCIA)).toBeVisible();
        await expect(hoja(p).getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
      }, async (p) => {
        // Le regresa la fecha desde la hoja ya al día (y queda como estaba para el siguiente ancho).
        await hoja(p).getByLabel('Cuándo vence').fill(antes);
        await hoja(p).getByRole('button', { name: new RegExp(`^Dejarle ${x.quedan} clases`) }).click();
        await expect(hoja(p)).toBeHidden();
      });
    } finally {
      await otra.close();
    }
  });

  test('16 · le cambiaron las clases y la fecha con la hoja abierta: las dos cajas en tierra', async ({ page, browser }, info) => {
    // Las mismas alumnas del primer 16 (corre después y las deja como estaban): otra hoja le quita una clase y le corre la fecha.
    const { cambio, cambioPc } = datosAlumnas().dinero;
    const x = deProyecto(info, cambio, cambioPc);
    const otra = await browser.newPage({ storageState: DUENA });
    let antes = '';
    try {
      await foto(page, info, x.studentId, 'dinero-16-dos', ajustar, async (p) => {
        await hoja(p).getByRole('button', { name: 'Darle una clase más' }).click();
        await hoja(p).getByRole('radio', { name: 'Corrección' }).click();
        await visit(otra, `/panel/alumnas?alumna=${x.studentId}`);
        await ajustar(otra);
        antes = await hoja(otra).getByLabel('Cuándo vence').inputValue();
        await hoja(otra).getByRole('button', { name: 'Quitarle una clase' }).click();
        await hoja(otra).getByLabel('Cuándo vence').fill(enUnAno(antes, 3));
        await hoja(otra).getByRole('radio', { name: 'Corrección' }).click();
        await hoja(otra).getByRole('button', { name: /^Dejarle / }).click();
        await expect(hoja(otra)).toBeHidden();
        await hoja(p).getByRole('button', { name: /^Dejarle 4 clases/ }).click();
        await expect(hoja(p).getByRole('alert')).toHaveText('Su paquete cambió mientras lo ajustabas. Ya está al día: revisa y vuelve a guardar.');
        await expect(hoja(p).getByText(`clases · al abrir tenía ${x.quedan}`)).toBeVisible();
        await expect(hoja(p).getByText(AL_ABRIR_VENCIA)).toBeVisible();
        await expect(hoja(p).getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
      }, async (p) => {
        // Le regresa la clase y la fecha desde la hoja ya al día (y queda como estaba para el siguiente ancho).
        await hoja(p).getByRole('button', { name: 'Darle una clase más' }).click();
        await hoja(p).getByLabel('Cuándo vence').fill(antes);
        await hoja(p).getByRole('button', { name: new RegExp(`^Dejarle ${x.quedan} clases`) }).click();
        await expect(hoja(p)).toBeHidden();
      });
    } finally {
      await otra.close();
    }
  });

  test('15 · como cortesía (Recepción no da cortesías: Gerencia)', async ({ page }, info) => {
    const k = datosAlumnas().dinero.otrasFormas.cortesia;
    await vender15(page, info, deProyecto(info, k.tel, k.pc).id, 'dinero-15-cortesia', {
      primero: async (h) => {
        await h.getByRole('button', { name: 'Es cortesía', exact: true }).click();
        await h.getByRole('button', { name: 'Es cortesía: dárselo', exact: true }).click();
      },
      luego: async (h) => {
        await forma(h, 'Efectivo').click();
        await h.getByRole('button', { name: /^Ya pagó / }).click();
      },
      titulo: 'Quedó guardada como cortesía',
      renglon: 'El cobro en efectivo no se guardó. Si sí pagó, avísale a Gerencia.',
    });
  });
});

const forma = (h: Locator, n: string) => h.getByRole('group', { name: 'Cómo paga' }).getByRole('button', { name: new RegExp(`^${n}`) });
const monto = (h: Locator, como: string, pesos: string) => h.getByRole('textbox', { name: `Cuánto paga ${como}` }).fill(pesos);

/**
 * El 15: le vende un 12 con `primero`; esa venta llega al servidor y su respuesta se pierde. Luego cambia la forma con `luego`
 * (que vuelve a tocar el botón) y la hoja dice con cuál quedó. Una sola venta: la ficha de atrás trae un solo paquete en fila.
 */
async function vender15(page: Page, info: TestInfo, studentId: string, nombre: string, o: { primero: (h: Locator) => Promise<void>; luego: (h: Locator) => Promise<void>; titulo: string; renglon: string }) {
  await fotoUnaVez(
    page,
    info,
    studentId,
    nombre,
    (p) => p.getByRole('button', { name: 'Vender paquete' }).click(),
    async (p) => {
      const h = hoja(p);
      await h.getByRole('radio', { name: /^12 clases/ }).click();
      await h.getByRole('button', { name: 'Seguir: cómo paga' }).click();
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
      await o.primero(h);
      await expect(h.getByRole('alert')).toBeVisible();
      await p.unrouteAll({ behavior: 'ignoreErrors' });
      await o.luego(h);
      await expect(h.getByRole('heading', { name: o.titulo })).toBeVisible();
      await expect(h.getByText(o.renglon)).toBeVisible();
      // Una sola venta: atrás, un solo paquete en fila (dos serían «Después sigue» y «Luego sigue»).
      const ficha = p.locator('[data-vista="ficha"]');
      await expect(ficha.getByText(/^Después sigue: 12 clases/)).toHaveCount(1);
      await expect(ficha.getByText(/^Luego sigue/)).toHaveCount(0);
    },
  );
}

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
    // Una alumna por proyecto y por forma (los dos pueden correr a la vez): cada una compra una sola vez.
    const { otraForma, otraFormaPc, otrasFormas: f } = datosAlumnas().dinero;
    const de = (k: { tel: { id: string }; pc: { id: string } }) => deProyecto(info, k.tel, k.pc).id;
    const aTarjeta = async (h: Locator, quitar: string[]) => {
      // Tocar es prender o apagar: se apagan las de antes y queda (o se prende) la tarjeta.
      for (const n of quitar) await forma(h, n).click();
      if ((await forma(h, 'Tarjeta').getAttribute('aria-pressed')) !== 'true') await forma(h, 'Tarjeta').click();
      await h.getByRole('button', { name: /^Ya pagó / }).click();
    };
    const aEfectivo = async (h: Locator, quitar: string) => {
      await forma(h, quitar).click();
      await forma(h, 'Efectivo').click();
      await h.getByRole('button', { name: /^Ya pagó / }).click();
    };
    const ya = (h: Locator) => h.getByRole('button', { name: /^Ya pagó / }).click();
    await vender15(page, info, deProyecto(info, otraForma, otraFormaPc).id, 'dinero-15', {
      primero: async (h) => {
        await forma(h, 'Efectivo').click();
        await ya(h);
      },
      luego: (h) => aTarjeta(h, ['Efectivo']),
      titulo: 'Quedó guardada en efectivo',
      renglon: 'El cambio a tarjeta no se guardó. Si pagó así, avísale a Gerencia.',
    });
    await vender15(page, info, de(f.tarjeta), 'dinero-15-tarjeta', {
      primero: async (h) => {
        await forma(h, 'Tarjeta').click();
        await ya(h);
      },
      luego: (h) => aEfectivo(h, 'Tarjeta'),
      titulo: 'Quedó guardada con tarjeta',
      renglon: 'El cambio a efectivo no se guardó. Si pagó así, avísale a Gerencia.',
    });
    await vender15(page, info, de(f.transferencia), 'dinero-15-transferencia', {
      primero: async (h) => {
        await forma(h, 'Transferencia').click();
        await ya(h);
      },
      luego: (h) => aEfectivo(h, 'Transferencia'),
      titulo: 'Quedó guardada por transferencia',
      renglon: 'El cambio a efectivo no se guardó. Si pagó así, avísale a Gerencia.',
    });
    await vender15(page, info, de(f.dos), 'dinero-15-dos', {
      primero: async (h) => {
        await forma(h, 'Efectivo').click();
        await h.getByRole('button', { name: 'Diferentes formas de pago' }).click(); // para repartir (crítica 1, 2026-12-15)
        await forma(h, 'Tarjeta').click();
        await monto(h, 'en efectivo', '1000');
        await ya(h);
      },
      luego: (h) => aTarjeta(h, ['Efectivo']),
      titulo: 'Quedó guardada en dos pagos',
      renglon: 'El cambio a tarjeta no se guardó. Si pagó así, avísale a Gerencia.',
    });
    await vender15(page, info, de(f.tres), 'dinero-15-tres', {
      primero: async (h) => {
        await forma(h, 'Efectivo').click();
        await h.getByRole('button', { name: 'Diferentes formas de pago' }).click(); // para repartir (crítica 1, 2026-12-15)
        await forma(h, 'Tarjeta').click();
        await forma(h, 'Transferencia').click();
        await monto(h, 'en efectivo', '1000');
        await monto(h, 'con tarjeta', '600');
        await ya(h);
      },
      luego: (h) => aTarjeta(h, ['Efectivo', 'Transferencia']),
      titulo: 'Quedó guardada en tres pagos',
      renglon: 'El cambio a tarjeta no se guardó. Si pagó así, avísale a Gerencia.',
    });
  });
});

import { expect, test, type Page, type Route, type TestInfo } from '@playwright/test';
import { fotoFija } from './capturas-comun';
import { DUENA, RECEPCION, visit } from './helpers';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_AJUSTES, 'Solo con CAPTURAS=1 y CAPTURAS_AJUSTES=1 (datos de Ajustes: «Promoción de enero», que no se vende).');
test.setTimeout(600_000);

const BASE = '/panel/ajustes/paquetes';
// Con las alumnas que tiene cada paquete en el dibujo (`?escena=1`, page.tsx): la foto arma la escena del dibujo.
const RUTA = `${BASE}?escena=1`;
const SALIDA = 'fidelidad/ajustes';
const ALTO: Record<number, number> = { 390: 844, 600: 960, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
// La tableta también a 600 (bloque 13, parte 7: tarjetas de tres en tres).
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390, 600, 768] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);

/**
 * Cada ancho: la página, lo que la abre y la foto (con una hoja abierta, solo lo que se ve; sin hoja, la página entera) y
 * lo que la deja como estaba. A 390, lo que mide la hoja (en celular, hasta el 85 % del alto) y sus renglones de apoyo.
 * A 1024, también con la letra «Más grande».
 */
async function fotoCon(page: Page, info: TestInfo, ruta: string, nombre: string, abrir?: () => Promise<void>, despues?: () => Promise<void>) {
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, ruta);
    await abrir?.();
    // El ratón fuera del botón que se tocó: en computadora, encima de un botón lo pinta en tierra (su :hover).
    if (abrir) await page.mouse.move(ancho - 1, ALTO[ancho] - 1);
    const opciones = { fullPage: !abrir };
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, opciones);
    const hoja = page.getByRole('dialog');
    if (abrir && ancho === 390 && (await hoja.count()) > 0) {
      const caja = await hoja.boundingBox();
      const apoyo = await hoja.locator('p:has(> svg + span)').count();
      const bajo = await hoja.evaluate((el) => (el.getAttribute('aria-describedby') ? 1 : 0));
      console.log(`MIDE ${nombre}: alto ${Math.round(caja?.height ?? 0)} de 844 (${Math.round(((caja?.height ?? 0) / 844) * 100)} %), renglones de apoyo ${apoyo}, bajo el título ${bajo}`);
    }
    if (ancho === 1024) {
      await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
      await fotoFija(page, `${SALIDA}/${ancho}/${nombre}-mas-grande.png`, opciones);
    }
    if (despues) await despues();
  }
}

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });

  test('paquetes', async ({ page }, info) => {
    const hoja = page.getByRole('dialog');
    /** La hoja de un paquete: su lápiz si se ve la tabla; si no, su tarjeta. */
    const abrirPaq = async (nombre: string) => {
      const lapiz = page.getByRole('button', { name: `Cambiar ${nombre}` });
      if (await lapiz.isVisible()) await lapiz.click();
      else await page.getByRole('main').getByRole('button', { name: new RegExp(`^${nombre}`) }).click();
      await expect(hoja).toBeVisible();
    };
    const abrir12 = () => abrirPaq('12 clases');
    const quedoComoEstaba = async () => {
      await page.getByRole('button', { name: 'Deshacer' }).click();
      await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
    };

    // Las acciones van por POST: con `detener`, se quedan esperando (las fotos de «Guardando…»; no se guarda nada). Las
    // detenidas se sueltan (abort) al cargar la página otra vez y antes de quitar la ruta: al quitarla, una detenida seguiría
    // al servidor y guardaría lo de la foto.
    let detener = false;
    const detenidas: Route[] = [];
    const soltar = async () => {
      for (const d of detenidas.splice(0)) await d.abort().catch(() => undefined);
    };
    await page.route(`**${BASE}*`, async (r) => {
      if (r.request().method() === 'POST' && detener) return void detenidas.push(r);
      if (r.request().resourceType() === 'document') await soltar();
      return r.continue();
    });
    const detenido = async (nombre: string, abrir: () => Promise<void>, ruta = RUTA) => {
      detener = true;
      await fotoCon(page, info, ruta, nombre, abrir);
      await soltar();
      detener = false;
    };

    await fotoCon(page, info, RUTA, 'paquetes');
    await fotoCon(page, info, `${RUTA}&fallar=paquetes`, 'paquetes-error');
    // Cargando (`loading.tsx`, junto a `carga3(3)`): la página tarda en leer (`?lento=paquetes`, solo en pruebas).
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await page.goto(`${RUTA}&lento=paquetes`, { waitUntil: 'commit' });
      await expect(page.getByRole('status').filter({ hasText: 'Cargando…' })).toHaveCount(1);
      await fotoFija(page, `${SALIDA}/${ancho}/paquetes-cargando.png`);
      await expect(page.getByRole('heading', { level: 1, name: 'Paquetes' })).toBeVisible({ timeout: 15_000 });
      await expect(page.getByText('Así salen en la app y en lumapilates.mx')).toBeVisible({ timeout: 15_000 });
    }
    await fotoCon(page, info, RUTA, 'paquetes-hoja', abrir12);
    await fotoCon(page, info, RUTA, 'paquetes-nuevo', async () => {
      await page.getByRole('main').getByRole('button', { name: 'Paquete nuevo' }).click();
      await expect(hoja).toHaveAccessibleName('Paquete nuevo');
    });
    await fotoCon(page, info, RUTA, 'paquetes-quitar', async () => {
      await abrir12();
      await hoja.getByRole('switch', { name: 'Se vende' }).click();
      await expect(hoja).toHaveAccessibleName('¿Dejar de vender 12 clases?');
    });
    await detenido('paquetes-guardando', async () => {
      await abrir12();
      await hoja.getByLabel('Precio').fill('2,200');
      await hoja.getByRole('button', { name: 'Guardar 12 clases' }).click();
      await expect(hoja.getByRole('button', { name: 'Guardando…' })).toBeVisible();
      await expect(hoja.getByRole('button', { name: 'No, dejarlo así' })).toHaveCount(0);
    });
    // Sin internet: no se guarda nada.
    const sinInternet = async (abrir: () => Promise<void>, texto = 'No se pudo guardar. Revisa tu internet y vuelve a intentar.') => {
      await abrir();
      await page.context().setOffline(true);
      await expect(hoja.getByRole('alert')).toHaveText(texto);
    };
    const conInternet = () => page.context().setOffline(false);
    await fotoCon(
      page,
      info,
      RUTA,
      'paquetes-hoja-error',
      () =>
        sinInternet(async () => {
          await abrir12();
          await hoja.getByLabel('Precio').fill('2,200');
          await page.context().setOffline(true);
          await hoja.getByRole('button', { name: 'Guardar 12 clases' }).click();
        }),
      conInternet,
    );

    // 1 · El vacío con los que no se venden debajo (`?vacio=1`: solo los que no se venden, como el dibujo, sin guardar nada).
    await fotoCon(page, info, `${RUTA}&vacio=1`, 'paquetes-vacio');

    // 2 · Los Términos al cambiar los días, con el «Listo» arriba; «Deshacer» lo regresa después de la foto.
    await fotoCon(
      page,
      info,
      `${RUTA}&terminos=1`,
      'paquetes-terminos',
      async () => {
        await abrirPaq('16 clases');
        await hoja.getByLabel('Días para usarlas').fill('60');
        await hoja.getByRole('button', { name: 'Guardar 16 clases' }).click();
        await expect(hoja).toHaveAccessibleName('Los Términos dicen otra cosa');
        await expect(page.getByText('Listo. 16 clases ya cambió en la app y en la web.')).toBeVisible();
      },
      async () => {
        await quedoComoEstaba();
        await expect(hoja).toBeHidden();
      },
    );

    // 3 · La hoja de uno que no se vende; volviendo a venderse (detenido); ya se vende otra vez (y se deja como estaba).
    const abrirPromo = () => abrirPaq('Promoción de enero');
    await fotoCon(page, info, RUTA, 'paquetes-fuera', abrirPromo);
    await detenido('paquetes-volviendo', async () => {
      await abrirPromo();
      await hoja.getByRole('switch', { name: 'Se vende' }).click();
      await expect(hoja.getByRole('switch', { name: 'Se vende' })).toHaveAttribute('aria-busy', 'true');
    });
    await fotoCon(
      page,
      info,
      RUTA,
      'paquetes-otravez',
      async () => {
        await abrirPromo();
        await hoja.getByRole('switch', { name: 'Se vende' }).click();
        await expect(page.getByText('Listo. Promoción de enero se vende otra vez.')).toBeVisible();
        await expect(hoja.getByRole('switch', { name: 'Se vende' })).toBeChecked();
      },
      async () => {
        await hoja.getByRole('switch', { name: 'Se vende' }).click();
        await hoja.getByRole('button', { name: 'Sí, dejar de venderlo' }).click();
        await expect(hoja).toBeHidden();
        await expect(page.getByText('Listo. Promoción de enero ya no se vende.')).toBeVisible();
      },
    );

    // 4 · La clase muestra y el Ilimitado: «Clases» apagado; en la muestra, «Es el recomendado» apagado y a la vista.
    await fotoCon(page, info, RUTA, 'paquetes-muestra', () => abrirPaq('Clase muestra'));
    await fotoCon(page, info, RUTA, 'paquetes-ilimitado', () => abrirPaq('Ilimitado'));

    // 5 · La pregunta con una y con ninguna (`?alumnas=N`, sin guardar nada), guardando y sin internet.
    const preguntar = async () => {
      await abrir12();
      await hoja.getByRole('switch', { name: 'Se vende' }).click();
      await expect(hoja).toHaveAccessibleName('¿Dejar de vender 12 clases?');
    };
    await fotoCon(page, info, `${RUTA}&alumnas=1`, 'paquetes-quitar-una', preguntar);
    await fotoCon(page, info, `${RUTA}&alumnas=0`, 'paquetes-quitar-cero', preguntar);
    await detenido('paquetes-quitando', async () => {
      await preguntar();
      await hoja.getByRole('button', { name: 'Sí, dejar de venderlo' }).click();
      await expect(hoja.getByRole('button', { name: 'Guardando…' })).toBeVisible();
    });
    await fotoCon(
      page,
      info,
      RUTA,
      'paquetes-quitar-error',
      () =>
        sinInternet(async () => {
          await preguntar();
          await page.context().setOffline(true);
          await hoja.getByRole('button', { name: 'Sí, dejar de venderlo' }).click();
        }),
      conInternet,
    );

    // 6 · El campo con su error (el servidor no lo acepta: no se guarda nada).
    // Decidido por el usuario (2026-12-13): la foto queda así. El botón dice «Guardar» más el nombre escrito (aquí «Guardar 8 clases»);
    // el dibujo trae «Guardar 12 clases», y eso no es diferencia de diseño: no se «arregla».
    await fotoCon(page, info, RUTA, 'paquetes-error-nombre', async () => {
      await abrir12();
      await hoja.getByLabel('Nombre', { exact: true }).fill('8 clases');
      await hoja.getByRole('button', { name: 'Guardar 8 clases' }).click();
      await expect(hoja.getByRole('alert')).toHaveText('Ya hay un paquete con ese nombre.');
    });
    await fotoCon(page, info, RUTA, 'paquetes-error-precio', async () => {
      await abrir12();
      await hoja.getByLabel('Precio').fill('$0');
      await hoja.getByRole('button', { name: 'Guardar 12 clases' }).click();
      await expect(hoja.getByRole('alert')).toHaveText('Un paquete no cuesta $0: para darlo sin cobrar, se da como cortesía.');
    });

    // 8 · Los «Listo», con los paquetes del dibujo (p13lis: «12 clases»): cambiar (su renglón de apoyo, que no se ve en la
    // lista, como en el dibujo) y dejar de vender; los dos se regresan con «Deshacer» después de la foto.
    await fotoCon(
      page,
      info,
      RUTA,
      'paquetes-listo',
      async () => {
        await abrir12();
        await hoja.getByLabel('Renglón de apoyo (opcional)').fill('El que más se vende');
        await hoja.getByRole('button', { name: 'Guardar 12 clases' }).click();
        await expect(hoja).toBeHidden();
        await expect(page.getByText('Listo. 12 clases ya cambió en la app y en la web.')).toBeVisible();
      },
      quedoComoEstaba,
    );
    await fotoCon(
      page,
      info,
      RUTA,
      'paquetes-listoq',
      async () => {
        await preguntar();
        await hoja.getByRole('button', { name: 'Sí, dejar de venderlo' }).click();
        await expect(hoja).toBeHidden();
        await expect(page.getByText('Listo. 12 clases ya no se vende.')).toBeVisible();
      },
      quedoComoEstaba,
    );

    await soltar();
    await page.unroute(`**${BASE}*`);
  });
});

test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });

  test('paquetes, solo para ver', async ({ page }, info) => {
    await fotoCon(page, info, RUTA, 'paquetes-recepcion');
    await fotoCon(page, info, `${RUTA}&vacio=1`, 'paquetes-vacio-recepcion');
  });
});

import { expect, test, type Page, type Route, type TestInfo } from '@playwright/test';
import { fotoFija } from './capturas-comun';
import { DUENA, RECEPCION, visit } from './helpers';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_AJUSTES, 'Solo con CAPTURAS=1 y CAPTURAS_AJUSTES=1 (datos de Ajustes: «Promoción de enero», que no se vende).');
test.setTimeout(600_000);

const BASE = '/panel/ajustes/paquetes';
// La escena del dibujo (`?escena=`, page.tsx): sus paquetes, con las alumnas que tiene cada uno. Los seis de siempre (casi
// todas las partes); además «Promoción de enero», que no se vende (la parte 3 y la tableta de la parte 7); los tres que no
// se venden (el vacío, parte 1). Los que crea una foto no salen (revisión C4, B2).
const LISTA = `${BASE}?escena=lista`;
const FUERA = `${BASE}?escena=fuera`;
const VACIO = `${BASE}?escena=1&vacio=1`;
type Ruta = string | ((ancho: number) => string);
/** La parte 7 (`p13tab`, conf 1): en tableta, la lista trae también «Promoción de enero», que no se vende (p13tab-600). */
const enTableta = (ancho: number, extra = '') => `${ancho >= 600 && ancho < 1024 ? FUERA : LISTA}${extra}`;
const conTableta: Ruta = (ancho) => enTableta(ancho);
const SALIDA = 'fidelidad/ajustes';
const minuscula = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const ALTO: Record<number, number> = { 390: 844, 600: 960, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
// La tableta también a 600 (bloque 13, parte 7: tarjetas de tres en tres).
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390, 600, 768] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);

/**
 * Cada ancho: la página, lo que la abre y la foto (con una hoja abierta, solo lo que se ve; sin hoja, la página entera) y
 * lo que la deja como estaba. A 390, lo que mide la hoja (en celular, hasta el 85 % del alto) y sus renglones de apoyo.
 * A 1024, también con la letra «Más grande».
 */
async function fotoCon(page: Page, info: TestInfo, ruta: Ruta, nombre: string, abrir?: () => Promise<void>, despues?: () => Promise<void>) {
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, typeof ruta === 'string' ? ruta : ruta(ancho));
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
    /** «Ya no se venden» empieza cerrada (crítica 1, F5): se abre antes de buscar uno de ahí. Sin ninguno, no está. */
    const abrirFuera = async () => {
      const b = page.getByRole('main').getByRole('button', { name: /^Ya no se venden/ });
      if ((await b.count()) === 0) return;
      if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click();
      await expect(b).toHaveAttribute('aria-expanded', 'true');
      await expect(page.getByRole('main').getByRole('region', { name: 'Ya no se venden', exact: true }).locator(':scope > div')).toBeVisible();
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
    const detenido = async (nombre: string, abrir: () => Promise<void>, ruta: Ruta = LISTA) => {
      detener = true;
      await fotoCon(page, info, ruta, nombre, abrir);
      await soltar();
      detener = false;
    };

    await fotoCon(page, info, conTableta, 'paquetes');
    await fotoCon(page, info, `${LISTA}&fallar=paquetes`, 'paquetes-error');
    // Cargando (`loading.tsx`, junto a `p14eca`: la tabla o las tarjetas en gris, bloque 14, E1): la página tarda en leer
    // (`?lento=paquetes`, solo en pruebas). Solo se ve una de las dos formas, la que toca a ese ancho.
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await page.goto(enTableta(ancho, '&lento=paquetes'), { waitUntil: 'commit' });
      await expect(page.getByRole('status', { name: 'Cargando' })).toHaveCount(1);
      await expect(page.getByRole('main').getByRole('button', { name: 'Paquete nuevo' })).toHaveCount(0);
      await fotoFija(page, `${SALIDA}/${ancho}/paquetes-cargando.png`);
      await expect(page.getByRole('heading', { level: 1, name: 'Paquetes' })).toBeVisible({ timeout: 15_000 });
      await expect(page.getByText('Así salen en la app y en lumapilates.mx')).toBeVisible({ timeout: 15_000 });
    }
    await fotoCon(page, info, conTableta, 'paquetes-hoja', abrir12);
    await fotoCon(page, info, conTableta, 'paquetes-nuevo', async () => {
      await page.getByRole('main').getByRole('button', { name: 'Paquete nuevo' }).click();
      await expect(hoja).toHaveAccessibleName('Paquete nuevo');
    });
    await fotoCon(page, info, conTableta, 'paquetes-quitar', async () => {
      await abrir12();
      await hoja.getByRole('button', { name: 'Dejar de vender' }).click();
      await expect(hoja).toHaveAccessibleName('¿Dejar de vender 12 clases?');
    });
    await detenido(
      'paquetes-guardando',
      async () => {
        await abrir12();
        // Con su «$», como el dibujo y como sale al abrir: el campo enseña lo escrito, sin darle formato.
        await hoja.getByLabel('Precio').fill('$2,200');
        await hoja.getByRole('button', { name: 'Guardar 12 clases' }).click();
        await expect(hoja.getByRole('button', { name: 'Guardando…' })).toBeVisible();
        await expect(hoja.getByRole('button', { name: 'No, dejarlo así' })).toHaveCount(0);
        // Mientras guarda, tampoco hay ✕ (D-69; crítica 1, 2026-12-15).
        await expect(hoja.getByRole('button', { name: 'Cerrar', exact: true })).toHaveCount(0);
      },
      conTableta,
    );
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
      conTableta,
      'paquetes-hoja-error',
      () =>
        sinInternet(async () => {
          await abrir12();
          await hoja.getByLabel('Precio').fill('$2,200');
          await page.context().setOffline(true);
          await hoja.getByRole('button', { name: 'Guardar 12 clases' }).click();
        }),
      conInternet,
    );

    // 1 · El vacío con los que no se venden debajo (`?vacio=1`: solo los que no se venden, como el dibujo, sin guardar nada).
    await fotoCon(page, info, VACIO, 'paquetes-vacio');

    // 2 · Los Términos al cambiar los días, con el «Listo» arriba; «Deshacer» lo regresa después de la foto.
    await fotoCon(
      page,
      info,
      `${LISTA}&terminos=1`,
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
    const abrirPromo = async () => {
      await abrirFuera();
      await abrirPaq('Promoción de enero');
    };
    await fotoCon(page, info, FUERA, 'paquetes-fuera', abrirPromo);
    await detenido('paquetes-volviendo', async () => {
      await abrirPromo();
      await hoja.getByRole('button', { name: 'Volver a vender' }).click();
      await expect(hoja.getByRole('button', { name: 'Guardando…' })).toBeVisible();
    }, FUERA);
    await fotoCon(
      page,
      info,
      FUERA,
      'paquetes-otravez',
      async () => {
        await abrirPromo();
        await hoja.getByRole('button', { name: 'Volver a vender' }).click();
        await expect(hoja).toBeHidden();
        await expect(page.getByText('Listo. Promoción de enero se vende otra vez.')).toBeVisible();
      },
      async () => {
        await abrirPaq('Promoción de enero');
        await hoja.getByRole('button', { name: 'Dejar de vender' }).click();
        await hoja.getByRole('button', { name: 'Sí, dejar de venderlo' }).click();
        await expect(hoja).toBeHidden();
        await expect(page.getByText('Listo. Promoción de enero ya no se vende.')).toBeVisible();
      },
    );

    // 4 · La clase muestra y el Ilimitado: «Clases» apagado; en la muestra, «Es el recomendado» apagado y a la vista.
    await fotoCon(page, info, LISTA, 'paquetes-muestra', () => abrirPaq('Clase muestra'));
    await fotoCon(page, info, LISTA, 'paquetes-ilimitado', () => abrirPaq('Ilimitado'));

    // 5 · La pregunta con una y con ninguna (`?alumnas=N`, sin guardar nada), guardando y sin internet.
    const preguntar = async () => {
      await abrir12();
      await hoja.getByRole('button', { name: 'Dejar de vender' }).click();
      await expect(hoja).toHaveAccessibleName('¿Dejar de vender 12 clases?');
    };
    await fotoCon(page, info, `${LISTA}&alumnas=1`, 'paquetes-quitar-una', preguntar);
    await fotoCon(page, info, `${LISTA}&alumnas=0`, 'paquetes-quitar-cero', preguntar);
    await detenido('paquetes-quitando', async () => {
      await preguntar();
      await hoja.getByRole('button', { name: 'Sí, dejar de venderlo' }).click();
      await expect(hoja.getByRole('button', { name: 'Guardando…' })).toBeVisible();
    });
    await fotoCon(
      page,
      info,
      LISTA,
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
    await fotoCon(page, info, LISTA, 'paquetes-error-nombre', async () => {
      await abrir12();
      await hoja.getByLabel('Nombre', { exact: true }).fill('8 clases');
      await hoja.getByRole('button', { name: 'Guardar 8 clases' }).click();
      await expect(hoja.getByRole('alert')).toHaveText('Ya hay un paquete con ese nombre.');
    });
    await fotoCon(page, info, LISTA, 'paquetes-error-precio', async () => {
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
      LISTA,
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
      LISTA,
      'paquetes-listoq',
      async () => {
        await preguntar();
        await hoja.getByRole('button', { name: 'Sí, dejar de venderlo' }).click();
        await expect(hoja).toBeHidden();
        await expect(page.getByText('Listo. 12 clases ya no se vende.')).toBeVisible();
        // Al cerrarse la pregunta, la página se queda donde estaba la tarjeta; el dibujo la enseña desde arriba (revisión C4,
        // diferencia 5), con «12 clases» ya en «Ya no se venden», que sigue cerrada (`listoq`, c1-c.js:172).
        await page.evaluate(() => window.scrollTo(0, 0));
      },
      quedoComoEstaba,
    );
    // «Listo» al crear, sin «Deshacer» (p13lis, `listonuevo`): «Promoción de enero» nueva, al final de los seis y a la venta.
    // Ya hay una que no se vende (e2e-prepare) y los nombres no se repiten: se le cambia el nombre antes, en la página sin
    // escena. Después, la nueva deja de venderse con otro nombre (no sale en ninguna escena) y la de antes recupera el suyo.
    const PROMO = 'Promoción de enero';
    const APARTE = `${PROMO} · aparte`;
    // La sembrada no se vende, y uno que no se vende solo se guarda volviéndolo a vender (crítica 1, F5): se renombra así
    // y deja de venderse otra vez.
    const renombrar = async (de: string, a: string) => {
      await abrirFuera();
      await abrirPaq(de);
      await hoja.getByLabel('Nombre', { exact: true }).fill(a);
      await hoja.getByRole('button', { name: 'Volver a vender' }).click();
      await expect(hoja).toBeHidden();
      await abrirPaq(a);
      await hoja.getByRole('button', { name: 'Dejar de vender' }).click();
      await hoja.getByRole('button', { name: 'Sí, dejar de venderlo' }).click();
      await expect(hoja).toBeHidden();
    };
    /** Se ve el paquete con ese nombre exacto en la página que está abierta. */
    const seVe = async (nombre: string) => (await page.getByRole('main').getByText(nombre, { exact: true }).locator('visible=true').count()) > 0;
    // Lo que esta foto movió y falta regresar (revisión C4 de las correcciones, B1): si se cae a la mitad, el `finally` lo
    // regresa igual; si no, ya lo regresó el `despues` de cada ancho y no queda nada.
    let tocado = false;
    const regresarPromo = async () => {
      if (!tocado) return;
      // La nueva, si se llegó a crear: en la escena `lista` solo sale si se vende (la sembrada no se vende). Deja de venderse
      // con otro nombre, que no sale en ninguna escena.
      await visit(page, LISTA);
      if (await seVe(PROMO)) {
        await abrirPaq(PROMO);
        await hoja.getByLabel('Nombre', { exact: true }).fill(`Foto ${Date.now()}`);
        await hoja.getByRole('button', { name: 'Dejar de vender' }).click();
        await hoja.getByRole('button', { name: 'Sí, dejar de venderlo' }).click();
        await expect(hoja).toBeHidden();
      }
      // La sembrada recupera su nombre, si se le alcanzó a cambiar.
      await visit(page, BASE);
      await abrirFuera();
      if (await seVe(APARTE)) await renombrar(APARTE, PROMO);
      tocado = false;
    };
    try {
      await fotoCon(
        page,
        info,
        LISTA,
        'paquetes-listonuevo',
        async () => {
          tocado = true;
          await visit(page, BASE);
          await renombrar(PROMO, APARTE);
          await visit(page, LISTA);
          await page.getByRole('main').getByRole('button', { name: 'Paquete nuevo' }).click();
          await hoja.getByLabel('Nombre', { exact: true }).fill(PROMO);
          await hoja.getByLabel('Renglón de apoyo (opcional)').fill('Solo este mes');
          await hoja.getByLabel('Precio').fill('$1,800');
          await hoja.getByLabel('Clases', { exact: true }).fill('10');
          await hoja.getByLabel('Días para usarlas').fill('30');
          await hoja.getByRole('button', { name: `Guardar ${minuscula(PROMO)}` }).click();
          await expect(hoja).toBeHidden();
          await expect(page.getByText(`Listo. ${PROMO} ya se vende en la app y en la web.`)).toBeVisible();
          await expect(page.getByRole('button', { name: 'Deshacer' })).toHaveCount(0);
          await expect(page.getByRole('main').getByText(PROMO, { exact: true }).locator('visible=true').first()).toBeVisible();
        },
        regresarPromo,
      );
    } finally {
      // Si regresarlo también falla, se avisa sin tapar el error de la foto.
      await regresarPromo().catch((e) => console.log(`No se pudo regresar «${PROMO}»: ${e}`));
    }

    await soltar();
    await page.unroute(`**${BASE}*`);
  });

  // Los topes (3c, F6), junto a `P15N.escena('xf-tope')`, `xf-nombre`, `xf-nombre-viejo` y `xf-nombre-error` de
  // p15n-a-zvc-pantallas.html (versión 1797927650-94fc). No guarda nada. Solas: --grep "los topes".
  // El dibujo trae la hoja de antes («Se vende» como interruptor y «No, dejarlo así»): eso no es diferencia (crítica 1, F5; D-69).
  test('paquetes, los topes', async ({ page }, info) => {
    const hoja = page.getByRole('dialog');
    const DE_ANTES = 'Promoción de regreso a clases de enero';
    const abrirDeAntes = async () => {
      const lapiz = page.getByRole('button', { name: `Cambiar ${DE_ANTES}` });
      if (await lapiz.isVisible()) await lapiz.click();
      else await page.getByRole('main').getByRole('button', { name: new RegExp(`^${DE_ANTES}`) }).click();
      await expect(hoja.getByText('Pasa de 30 letras: en Caja sale cortado.')).toBeVisible();
    };
    await fotoCon(page, info, `${BASE}?escena=tope`, 'paquetes-tope');
    // El nombre en un renglón donde está la tabla (p3-linea.css:153), y los más anchos de 40 letras, sin salirse ni cortarse.
    // Solo se cambia el texto en la página: no se guarda.
    const ANCHOS = ['PROMOCIÓN DE REGRESO A CLASES DE ENERO MX', 'WWWWWWW MMMMMMM WWWWWWW MMMMMMM WWWWWWWW', 'W'.repeat(40)];
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      for (const letra of ['', 'mas-grande']) {
        await visit(page, `${BASE}?escena=tope`);
        await page.evaluate((l) => void (document.documentElement.dataset.letra = l), letra);
        const nombre = page.getByRole('main').getByText(DE_ANTES, { exact: true }).filter({ visible: true });
        await expect(nombre).toHaveCount(1);
        const enTabla = await page.getByRole('main').getByRole('table').first().isVisible();
        if (enTabla) expect(await nombre.evaluate((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight))), `${ancho} ${letra}: un renglón`).toBe(1);
        const b = await nombre.elementHandle();
        for (const [i, texto] of ANCHOS.entries()) {
          const sobra = await b!.evaluate((el, t) => {
            el.textContent = t;
            const caja = el.closest('table')?.parentElement ?? el.closest('li')!.querySelector('button, div')!;
            const e = getComputedStyle(caja);
            const orilla = caja.getBoundingClientRect().right - parseFloat(e.paddingRight);
            const derechas = [el, el.closest('table') ?? el].map((x) => x.getBoundingClientRect().right);
            return Math.max(...derechas.map((d) => d - orilla), el.scrollWidth - el.clientWidth, document.documentElement.scrollWidth - innerWidth);
          }, texto);
          expect(sobra, `${ancho} ${letra}: «${texto}» se sale`).toBeLessThanOrEqual(1);
          if (i === 1) await fotoFija(page, `${SALIDA}/${ancho}/paquetes-tope-ancho${letra ? `-${letra}` : ''}.png`, { fullPage: true });
        }
      }
    }
    await fotoCon(page, info, LISTA, 'paquetes-nombre', async () => {
      await page.getByRole('main').getByRole('button', { name: 'Paquete nuevo' }).click();
      await hoja.getByLabel('Nombre', { exact: true }).fill('Promoción de San Valentín 2027');
      await hoja.getByLabel('Precio').fill('$1,700');
      await expect(hoja.getByText('30 de 30')).toBeVisible();
    });
    await fotoCon(page, info, `${BASE}?escena=viejo`, 'paquetes-nombre-viejo', abrirDeAntes);
    await fotoCon(page, info, `${BASE}?escena=viejo`, 'paquetes-nombre-error', async () => {
      await abrirDeAntes();
      await hoja.getByLabel('Nombre', { exact: true }).fill('Promoción de regreso a clases enero');
      await expect(hoja.getByRole('alert')).toHaveText('El nombre va hasta 30 letras.');
    });
  });
});

test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });

  test('paquetes, solo para ver', async ({ page }, info) => {
    await fotoCon(page, info, conTableta, 'paquetes-recepcion');
    await fotoCon(page, info, VACIO, 'paquetes-vacio-recepcion');
  });
});

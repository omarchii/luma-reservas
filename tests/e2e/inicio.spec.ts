import { expect, test, type Page, type Request as Pedido } from '@playwright/test';
import { PARTES, type Parte } from '../../src/components/shell/nav-items';
import { laHora, studioInstant, timeLabel } from '../../src/lib/booking/time';
import { HREF_SEMANA, hrefDeClase, hrefDelDia } from '../../src/lib/equipo/inicio/enlaces';
import { fechaLarga, nombreDelDia } from '../../src/lib/equipo/inicio/fechas';
import { NETWORK_ERROR } from '../../src/lib/messages';
import { MENU_COOKIE } from '../../src/lib/panel/menu-cookie';
import { COACH_INICIO, DUENA, RECEPCION, datosDelInicio, inicioListo, revisarAccesibilidad, visit } from './helpers';

// El Inicio del panel (spec del panel, parte 2, sección 5). Cada pieza tiene su `describe`; lo que debe salir (nombres,
// horas y clases) lo deja scripts/e2e-inicio.ts en tests/e2e/fixtures/inicio.json (`datosDelInicio()`, helpers.ts). Las
// pruebas que gastan estado («Ya lo vi», «Ya se enteró») corren solo en el proyecto `computadora`.

const SALUDO = /^(Buenos días|Buenas tardes|Buenas noches), /;
/** Lo que dice una sección que no cargó, también al volver a fallar (bloque 9, `falla8`). */
const NO_CARGO = 'Esta parte no cargó.';

/** Espera a que terminen las entradas (`.rise` sube 8 px con su retraso): antes de medir dónde quedó cada pieza. */
const quieta = (page: Page) =>
  page.evaluate(() => Promise.all(document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished.catch(() => undefined))));

test.describe('La foto y el saludo', () => {
  test.describe('Gerencia', () => {
    test.use({ storageState: DUENA });
    test('la fecha, el saludo y la frase del día', async ({ page }) => {
      await visit(page, '/panel');
      await expect(page.getByRole('main').getByText(fechaLarga(datosDelInicio().hoy), { exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^(Buenos días|Buenas tardes|Buenas noches), Ximena\.$/);
      await expect(page.getByText(/^\d+ clases? · van \d+ de \d+ lugares$|^Hoy hay \d+ clases? y van \d+ de \d+ lugares\./).filter({ visible: true })).toHaveCount(1);
    });
  });

  test.describe('Recepción', () => {
    test.use({ storageState: RECEPCION });
    test('ve el día de todo el estudio', async ({ page }) => {
      await visit(page, '/panel');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(/, Recepción\.$/);
      await expect(page.getByText(/^\d+ clases? · van |^Hoy hay \d+ clases? y van /).filter({ visible: true })).toHaveCount(1);
    });
  });

  test.describe('Coach', () => {
    test.use({ storageState: COACH_INICIO });
    test('cuenta solo sus clases', async ({ page }, info) => {
      await visit(page, '/panel');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(SALUDO);
      const frase = info.project.name === 'computadora' ? /^Hoy das \d+ clases? y van \d+ de \d+ lugares\./ : /^\d+ clases? · van \d+ de \d+ lugares$/;
      await expect(page.getByText(frase).filter({ visible: true })).toHaveCount(1);
    });
    test('sin números ni seguimiento', async ({ page }) => {
      await visit(page, '/panel');
      await inicioListo(page);
      await expect(page.getByRole('heading', { name: /^Para seguimiento/ })).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Cómo va el estudio' })).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Lo último' })).toHaveCount(0);
    });
    test('sin problemas de accesibilidad', async ({ page }) => {
      await visit(page, '/panel');
      await inicioListo(page);
      await revisarAccesibilidad(page);
    });
  });

  test.describe('Cargando y sin poder cargar', () => {
    test.use({ storageState: DUENA });
    test('el error del día dice qué hacer y «Intentar de nuevo»', async ({ page }) => {
      await visit(page, '/panel/muestrario/inicio?estado=error');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(SALUDO);
      await expect(page.getByRole('alert').filter({ hasText: 'No pudimos cargar tu día' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Intentar de nuevo' })).toBeEnabled();
      await revisarAccesibilidad(page);
    });
    test('una sección con un título para cada ancho se llama como el que se ve', async ({ page }, info) => {
      await visit(page, '/panel/muestrario/inicio?estado=clases');
      const [seVe, noSeVe] = info.project.name === 'computadora' ? ['Las clases de hoy', 'Las clases que siguen'] : ['Las clases que siguen', 'Las clases de hoy'];
      await expect(page.getByRole('region', { name: seVe, exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: seVe, exact: true })).toBeVisible();
      await expect(page.getByText(noSeVe, { exact: true })).toBeHidden();
    });
    test('«Las clases de hoy» que no cargó deja «Ver la semana» junto al título, solo en computadora', async ({ page }, info) => {
      await visit(page, '/panel/muestrario/inicio?estado=clases');
      const computadora = info.project.name === 'computadora';
      const seccion = page.getByRole('region', { name: computadora ? 'Las clases de hoy' : 'Las clases que siguen', exact: true });
      await expect(seccion.getByRole('alert')).toHaveText(NO_CARGO);
      await expect(seccion.getByRole('button', { name: 'Intentar de nuevo' })).toBeVisible();
      const semana = seccion.getByRole('link', { name: 'Ver la semana' });
      if (!computadora) return void (await expect(semana).toHaveCount(0));
      await expect(semana).toHaveAttribute('href', HREF_SEMANA);
      // En el renglón del título, a su derecha.
      const t = (await seccion.getByRole('heading').boundingBox())!;
      const l = (await semana.boundingBox())!;
      expect(Math.abs(l.y + l.height / 2 - (t.y + t.height / 2))).toBeLessThanOrEqual(4);
      expect(l.x).toBeGreaterThan(t.x + t.width);
    });
    test('una sección que falló se vuelve a pedir sola, sin perder el foco', async ({ page }) => {
      await visit(page, '/panel/muestrario/inicio?estado=seccion');
      const seccion = page.getByRole('region', { name: 'Lo último' });
      const reintentar = seccion.getByRole('button', { name: 'Intentar de nuevo' });
      await expect(seccion.getByRole('alert')).toHaveText(NO_CARGO);

      // Vuelve a fallar (sin internet): dice lo mismo, con un aviso nuevo (el lector lo repite), y el foco sigue en la liga.
      // El de antes se marca: como el texto no cambia, solo así se sabe que ya volvió a fallar.
      await seccion.getByRole('alert').evaluate((e) => void (e.dataset.antes = ''));
      await page.route('**/panel/muestrario/inicio**', (r) => (r.request().method() === 'POST' ? r.abort() : r.fallback()));
      await reintentar.click();
      await expect(seccion.locator('[role="alert"]:not([data-antes])')).toHaveText(NO_CARGO);
      await expect(seccion.getByRole('alert')).toHaveCount(1);
      await expect(reintentar).toBeEnabled();
      await expect(reintentar).toBeFocused();

      // Ahora sí: el error y la liga se van (la liga se queda mientras carga) y el foco no se pierde.
      await page.unroute('**/panel/muestrario/inicio**');
      await reintentar.click();
      await expect(page.getByRole('button', { name: 'Intentar de nuevo' })).toHaveCount(0);
      await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
      await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('main'))).toBe(true);
    });
  });
});

test.describe('Te esperan', () => {
  const seccion = (page: Page) => page.getByRole('region', { name: /^Te esperan/ });
  const tarjeta = (page: Page, que: RegExp | string) => seccion(page).getByRole('listitem').filter({ hasText: que });

  test.describe('Gerencia', () => {
    test.use({ storageState: DUENA });
    test('la pausa por contestar y la alumna que no se ha enterado, en su orden', async ({ page }) => {
      await visit(page, '/panel');
      await expect(tarjeta(page, 'Mariana pide congelar su paquete').getByRole('button', { name: 'Revisar' })).toBeVisible();
      await expect(tarjeta(page, 'Natalia no se ha enterado de la cancelación').getByRole('button', { name: 'Llamarle' })).toBeVisible();
      const textos = await seccion(page).getByRole('listitem').allInnerTexts();
      expect(textos.findIndex((t) => t.includes('Natalia'))).toBeLessThan(textos.findIndex((t) => t.includes('Mariana')));
      await revisarAccesibilidad(page);
    });
    test('si falló, «Intentar de nuevo» trae sus tarjetas y el foco pasa al título', async ({ page }) => {
      await visit(page, '/panel/muestrario/inicio?estado=te-esperan');
      await expect(seccion(page).getByRole('alert')).toHaveText(NO_CARGO);
      await expect(seccion(page).getByRole('listitem')).toHaveCount(0);
      await seccion(page).getByRole('button', { name: 'Intentar de nuevo' }).click();
      await expect(tarjeta(page, 'Mariana pide congelar su paquete').getByRole('button', { name: 'Revisar' })).toBeVisible();
      await expect(tarjeta(page, 'Natalia no se ha enterado de la cancelación')).toBeVisible();
      await expect(seccion(page).getByRole('alert')).toHaveCount(0);
      await expect(page.getByRole('heading', { name: /^Te esperan/ })).toBeFocused();
      await revisarAccesibilidad(page);

      // La página se vuelve a leer y ya no trae el error: la sección se monta de nuevo y el foco sigue en su título.
      await page.evaluate(() => (window as unknown as { next: { router: { replace: (href: string) => void } } }).next.router.replace('/panel/muestrario/inicio?estado=aldia'));
      await expect(seccion(page).getByText('Nada te espera')).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Te esperan' })).toBeFocused();
    });
  });

  test.describe('Recepción', () => {
    test.use({ storageState: RECEPCION });
    test('en el teléfono se deslizan de lado, sin mover la página, y con el teclado se llega a todas', async ({ page, isMobile }) => {
      test.skip(!isMobile, 'Solo teléfono');
      await page.setViewportSize({ width: 390, height: 844 });
      await visit(page, '/panel');
      const botones = seccion(page).getByRole('listitem').getByRole('button');
      await expect(botones.last()).not.toBeInViewport();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      await botones.first().focus();
      for (const boton of (await botones.all()).slice(1)) {
        await page.keyboard.press('Tab');
        await expect(boton).toBeFocused();
        await expect(boton).toBeInViewport({ ratio: 1 });
      }
    });
  });

  test.describe('Coach', () => {
    test.use({ storageState: COACH_INICIO });
    test('pasar lista lleva a su clase', async ({ page }) => {
      const { claseDeHoy: c } = datosDelInicio();
      await visit(page, '/panel');
      const ligas = tarjeta(page, `Pasa lista de ${laHora(c.hora)}`).getByRole('link', { name: 'Pasar lista' });
      await expect(ligas).toHaveAttribute('href', `/panel/clases?dia=${c.dia}&clase=${c.id}`);
    });
  });

  // «Ya lo vi» gasta el aviso: solo en computadora, y en este orden.
  test.describe('«Ya lo vi»', () => {
    test.beforeEach(({}, info) => void test.skip(info.project.name !== 'computadora', 'Gasta el aviso: solo computadora'));
    const VIEW_AS_BLOCKED = 'Estás usando "Ver como". Vuelve a tu cuenta para hacer cambios.';
    const cambio = (page: Page) => {
      const c = datosDelInicio().claseMovida;
      return tarjeta(page, new RegExp(`^Tu clase de ${laHora(c.antes)} del .+ pasó a ${laHora(c.hora)}`));
    };

    test.describe('en «Ver como»', () => {
      test.use({ storageState: DUENA });
      test('no guarda nada: la tarjeta se queda y dice por qué', async ({ page }) => {
        await visit(page, '/panel/usuarios');
        await page.getByRole('link', { name: /Coach Inicio/ }).first().click();
        await page.getByRole('button', { name: 'Ver el panel como Coach Inicio' }).click();
        await expect(page).toHaveURL(/\/panel$/);
        await cambio(page).getByRole('button', { name: 'Ya lo vi' }).click();
        await expect(cambio(page).getByRole('alert')).toHaveText(VIEW_AS_BLOCKED);
        await expect(cambio(page).getByText(/^Mañana, /)).toHaveCount(0);
        await page.getByRole('region', { name: 'Ver como' }).getByRole('button', { name: 'Volver a mi panel' }).click();
        await expect(page.getByRole('region', { name: 'Ver como' })).toHaveCount(0);
      });
    });

    test.describe('la coach', () => {
      test.use({ storageState: COACH_INICIO });
      test('sin red se queda; al guardarse la tarjeta se va, baja la campana y el foco pasa a la que sigue', async ({ page }) => {
        await visit(page, '/panel');
        const campana = page.getByRole('button', { name: /^Avisos, / });
        await expect(campana).toHaveAccessibleName('Avisos, 1 sin leer');
        const boton = cambio(page).getByRole('button', { name: 'Ya lo vi' });
        await page.route('**/panel', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()));
        await boton.click();
        await expect(cambio(page).getByRole('alert')).toContainText('Revisa tu internet');
        await page.unroute('**/panel');
        await boton.click();
        await expect(page.getByText('Listo.', { exact: true })).toBeVisible();
        await expect(cambio(page)).toHaveCount(0);
        await expect(campana).toHaveAccessibleName('Avisos, ninguno nuevo');
        await expect(seccion(page).getByRole('link', { name: 'Pasar lista' })).toBeFocused();
        await page.reload();
        await inicioListo(page);
        await expect(seccion(page).getByRole('listitem')).toHaveCount(1);
        await expect(cambio(page)).toHaveCount(0);
      });
    });
  });

  // En celular y tableta, con tarjetas de muestra (no gastan ningún aviso): el error va corto y el botón se queda (bloque 9, js:120).
  test.describe('«Ya lo vi» sin red, la coach en el teléfono', () => {
    test.use({ storageState: COACH_INICIO });
    test('«No se guardó. Intenta de nuevo.» y «Ya lo vi» a la vista', async ({ page, isMobile }) => {
      test.skip(!isMobile, 'Solo teléfono (en computadora, «la coach», arriba)');
      await page.route('**/panel/muestrario/inicio**', (r) => (r.request().method() === 'POST' ? r.abort() : r.fallback()));
      for (const ancho of [page.viewportSize()!.width, 768]) {
        await page.setViewportSize({ width: ancho, height: 844 });
        await visit(page, '/panel/muestrario/inicio?estado=cambios');
        const una = tarjeta(page, 'Tu clase de las 2:00 PM');
        const boton = una.getByRole('button', { name: 'Ya lo vi' });
        await boton.click();
        await expect(una.getByRole('alert')).toHaveText('No se guardó. Intenta de nuevo.');
        await expect(boton).toBeEnabled();
        await boton.scrollIntoViewIfNeeded();
        await expect(boton).toBeInViewport({ ratio: 1 });
        await expect(una.getByRole('alert')).toBeInViewport({ ratio: 1 });
      }
    });
  });

  // El error de una tarjeta que ya estaba en la lista llega suave, como todo lo que llega; con «reducir movimiento», quieto.
  // Sin red, no gasta nada (tarjetas de muestra).
  test.describe('el error de una tarjeta que ya estaba llega suave', () => {
    test.use({ storageState: DUENA });
    /** Toca «Ya lo vi» sin red y devuelve la opacidad del error de la tarjeta en cuanto entra a la página. */
    const opacidadAlLlegar = async (page: Page) => {
      await visit(page, '/panel/muestrario/inicio?estado=cambios');
      const boton = seccion(page).getByRole('button', { name: /^Ya lo vi/ }).first();
      await expect(boton).toBeVisible();
      await page.evaluate(() => {
        const w = window as unknown as { opacidades: string[] };
        w.opacidades = [];
        new MutationObserver((cambios) => {
          for (const c of cambios)
            for (const n of c.addedNodes) {
              const el = n instanceof HTMLElement ? (n.matches('[role="alert"]') ? n : n.querySelector('[role="alert"]')) : null;
              if (el?.closest('[data-tarjeta]')) w.opacidades.push(getComputedStyle(el).opacity);
            }
        }).observe(document.body, { childList: true, subtree: true });
      });
      await page.context().setOffline(true);
      try {
        await boton.click();
        await expect(seccion(page).locator('[data-tarjeta] [role="alert"]').first()).toBeVisible();
      } finally {
        await page.context().setOffline(false);
      }
      const opacidades = await page.evaluate(() => (window as unknown as { opacidades: string[] }).opacidades);
      expect(opacidades.length, 'el error entró a la página como algo nuevo').toBeGreaterThan(0);
      return opacidades[0];
    };
    test('entra apagado y se aclara', async ({ page }) => {
      expect(Number(await opacidadAlLlegar(page))).toBeLessThan(1);
    });
    test('con «reducir movimiento», ya entero', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      expect(await opacidadAlLlegar(page)).toBe('1');
    });
  });

  // La última publicación falló (elección 1 del bloque 9): lo dice la tarjeta de publicar, con tarjetas de muestra.
  test.describe('la publicación que falló', () => {
    test.use({ storageState: DUENA });
    const FALLO = 'La última vez no se pudo publicar';
    /** «Revisar»: en computadora abre el panel lateral; en el teléfono lleva a Publicar. */
    const revisar = async (page: Page, t: ReturnType<typeof tarjeta>, computadora: boolean) => {
      if (computadora) {
        await t.getByRole('button', { name: /^Revisar/ }).click();
        await expect(page.getByRole('dialog')).toBeVisible();
        return;
      }
      await expect(t.getByRole('button', { name: /^Revisar/ })).toHaveCount(0);
      const liga = t.getByRole('link', { name: /^Revisar/ });
      await expect(liga).toHaveAttribute('href', '/panel/publicar');
      await liga.click();
      await expect(page).toHaveURL(/\/panel\/publicar$/);
    };
    test('con cambios pendientes, el aviso toma el lugar del renglón', async ({ page }, info) => {
      await visit(page, '/panel/muestrario/inicio?estado=publicar-fallo');
      const t = tarjeta(page, /^Hay 3 cambios sin publicar en tu página/);
      await expect(t).toHaveCount(1);
      await expect(t.getByText(FALLO, { exact: true })).toBeVisible();
      await expect(t).not.toContainText('Estudio, Equipo o Galería');
      // Es un aviso que ya estaba al cargar, no un error: el lector no lo grita.
      await expect(t.getByRole('alert')).toHaveCount(0);
      await revisarAccesibilidad(page);
      await revisar(page, t, info.project.name === 'computadora');
    });
    // Decisión del usuario en el J3: si ya no queda nada que publicar, la falla no se enseña (ni tarjeta, ni aviso, ni suma al
    // «· N»), para que «Revisar» nunca lleve a un «Tu página está al día» sin salida.
    test('sin cambios pendientes, no se enseña la falla', async ({ page }) => {
      await visit(page, '/panel/muestrario/inicio?estado=publicar-fallo-sin');
      // Las tres tarjetas de muestra ya están: lo que no sale, no sale porque no va, no porque falte cargar.
      for (const quien of ['Natalia', 'Regina', 'Mariana']) await expect(tarjeta(page, quien)).toHaveCount(1);
      await expect(seccion(page).getByRole('listitem')).toHaveCount(3);
      await expect(seccion(page).getByRole('heading', { level: 2 })).toHaveText(/^Te esperan\s*·\s*3$/);
      await expect(page.getByText(FALLO)).toHaveCount(0);
      await expect(page.getByText('Puedes intentarlo otra vez')).toHaveCount(0);
      await expect(tarjeta(page, /sin publicar/)).toHaveCount(0);
      await expect(seccion(page).locator('a[href="/panel/publicar"]')).toHaveCount(0);
    });
  });

  // Con tarjetas de muestra (no gastan ningún aviso). La respuesta se detiene para moverse mientras guarda.
  test.describe('«Ya lo vi» mientras la persona hace otra cosa', () => {
    test.use({ storageState: DUENA });
    const abrir = async (page: Page) => {
      await page.setViewportSize({ ...page.viewportSize()!, height: 420 });
      await visit(page, '/panel/muestrario/inicio?estado=cambios');
      let soltar = () => {};
      const suelta = new Promise<void>((ok) => (soltar = ok));
      await page.route('**/panel/muestrario/inicio**', async (r) => {
        if (r.request().method() === 'POST') await suelta;
        await r.continue();
      });
      const una = (n: number) => tarjeta(page, `Tu clase de las ${n}:00 PM`);
      await una(1).getByRole('button', { name: 'Ya lo vi' }).click();
      await expect(una(1).getByRole('button')).toHaveAttribute('aria-busy', 'true');
      return { una, soltar };
    };
    test('si ya está en otra tarjeta, el foco se queda ahí y la página no se mueve', async ({ page }) => {
      const { una, soltar } = await abrir(page);
      await una(3).getByRole('button').focus();
      const antes = await page.evaluate(() => scrollY);
      soltar();
      await expect(una(1)).toHaveCount(0);
      await expect(una(3).getByRole('button')).toBeFocused();
      expect(await page.evaluate(() => scrollY)).toBe(antes);
    });
    test('si abrió una hoja, el foco no se sale de ella', async ({ page }) => {
      const { una, soltar } = await abrir(page);
      await page.getByRole('region', { name: 'Hacer algo' }).getByRole('button', { name: 'Reservar' }).click();
      const buscar = page.getByRole('dialog').getByRole('searchbox');
      await buscar.focus();
      soltar();
      await expect(page.locator('[data-tarjeta]')).toHaveCount(2);
      await expect(buscar).toBeFocused();
      await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
      await expect(una(1)).toHaveCount(0);
    });
  });

  test.describe('al día', () => {
    test.use({ storageState: RECEPCION });
    test('«Nada te espera»', async ({ page }) => {
      await visit(page, '/panel/muestrario/inicio?estado=aldia');
      await expect(seccion(page).getByText('Nada te espera')).toBeVisible();
      await expect(seccion(page).getByRole('listitem')).toHaveCount(0);
      await revisarAccesibilidad(page);
    });
  });
});

test.describe('Hacer algo', () => {
  const seccion = (page: Page) => page.getByRole('region', { name: 'Hacer algo' });
  // Los de Clases y Alumnas se prenden solos con su pantalla (`existe`, nav-items.ts); «Nueva alumna», con la pieza del
  // alta: la mira tests/inicio-circulos.test.ts.
  const existe = (parte: Parte) => PARTES.some((p) => p.parte === parte && p.existe);
  const nombres = async (page: Page) => {
    await inicioListo(page);
    await expect(seccion(page)).toBeVisible();
    return (await seccion(page).getByRole('listitem').allInnerTexts()).map((t) => t.trim()).filter((t) => t !== 'Nueva alumna');
  };

  test.describe('Gerencia', () => {
    test.use({ storageState: DUENA });
    test('reservar y cancelar, sin «Cobrar» ni lo de las coaches', async ({ page }) => {
      await visit(page, '/panel');
      expect(await nombres(page)).toEqual(['Reservar', ...(existe('clases') ? ['Cancelar'] : [])]);
    });
    test('«Cancelar» pregunta aquí mismo: ¿qué clase?, ¿a quién?, «Regresar» y la ✕, sin salir del Inicio (crítica 1, F9)', async ({ page }) => {
      test.skip(!existe('clases'), 'Sin Clases no hay atajo.');
      await visit(page, '/panel');
      await seccion(page).getByRole('button', { name: 'Cancelar' }).click();
      const hoja = page.getByRole('dialog');
      await expect(hoja).toHaveAccessibleName('¿Qué clase?');
      // La primera clase que aún no empieza: si hoy ya no queda ninguna, la de otro día, con la flecha.
      const clases = hoja.getByRole('button', { name: /, con .+, \d+ de \d+$/ });
      await expect(hoja.getByText('Cargando las clases…')).toHaveCount(0);
      for (let n = 0; n < 3 && (await clases.count()) === 0; n++) {
        await hoja.getByRole('button', { name: 'El día siguiente' }).click();
        await expect(hoja.getByText('Cargando las clases…')).toHaveCount(0);
      }
      await clases.first().click();
      await expect(hoja).toHaveAccessibleName(/^(¿A quién le cancelas\?|Nadie ha reservado)$/);
      await expect(hoja.getByRole('button', { name: 'Cancelar toda la clase' })).toBeVisible();
      await revisarAccesibilidad(page, '[role="dialog"]');
      await hoja.getByRole('button', { name: 'Regresar' }).click();
      await expect(hoja).toHaveAccessibleName('¿Qué clase?');
      await hoja.getByRole('button', { name: 'Cerrar', exact: true }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page).toHaveURL(/\/panel$/);
    });
    test('«Reservar» abre reservar por una alumna: quién, qué día y qué clase', async ({ page }) => {
      await visit(page, '/panel');
      const abrir = seccion(page).getByRole('button', { name: 'Reservar' });
      await abrir.click();
      const hoja = page.getByRole('dialog', { name: 'Reservar por una alumna' });
      await hoja.getByRole('searchbox', { name: '¿Para quién?' }).fill('natalia');
      await hoja.getByRole('button', { name: /^Natalia/ }).first().click();
      await expect(page.getByRole('dialog', { name: '¿A qué clase?' }).getByRole('button', { name: 'El día siguiente' })).toBeEnabled();
      await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(abrir).toBeFocused();
    });
  });

  test.describe('Recepción', () => {
    test.use({ storageState: RECEPCION });
    test('reservar, cancelar (sus reservas) y vender', async ({ page }) => {
      await visit(page, '/panel');
      expect(await nombres(page)).toEqual(['Reservar', ...(existe('clases') ? ['Cancelar'] : []), ...(existe('alumnas') ? ['Vender paquete'] : [])]);
    });
    test('«Cancelar»: solo clases con alumnas y sin «Cancelar toda la clase» (crítica 1, F9)', async ({ page }) => {
      test.skip(!existe('clases'), 'Sin Clases no hay atajo.');
      await visit(page, '/panel');
      await seccion(page).getByRole('button', { name: 'Cancelar' }).click();
      const hoja = page.getByRole('dialog');
      await expect(hoja).toHaveAccessibleName('¿Qué clase?');
      const clases = hoja.getByRole('button', { name: /, con .+, \d+ de \d+$/ });
      await expect(hoja.getByText('Cargando las clases…')).toHaveCount(0);
      for (let n = 0; n < 3 && (await clases.count()) === 0; n++) {
        await hoja.getByRole('button', { name: 'El día siguiente' }).click();
        await expect(hoja.getByText('Cargando las clases…')).toHaveCount(0);
      }
      await expect(hoja.getByRole('button', { name: /, 0 de \d+$/ })).toHaveCount(0);
      await clases.first().click();
      await expect(hoja).toHaveAccessibleName('¿A quién le cancelas?');
      await expect(hoja.getByRole('button', { name: /^Cancelar la reserva de / }).first()).toBeVisible();
      await expect(hoja.getByRole('button', { name: 'Cancelar toda la clase' })).toHaveCount(0);
    });
  });

  test.describe('Coach', () => {
    test.use({ storageState: COACH_INICIO });
    test('pasar lista, su semana y su perfil', async ({ page }) => {
      await visit(page, '/panel');
      expect(await nombres(page)).toEqual([...(existe('clases') ? ['Pasar lista', 'Mi semana'] : []), 'Mi perfil']);
      await seccion(page).getByRole('link', { name: 'Mi perfil' }).click();
      await expect(page).toHaveURL(/\/panel\/mi-perfil$/);
    });
  });
});

// Lo que tenía el Inicio de producción y aquí ya no sale (spec 5.10). Los cambios de perfil, con una solicitud de verdad, en
// solicitudes.flujo.ts; «Mi perfil» en la barra y en el menú, en contenido.spec.ts.
test.describe('Lo que se fue del Inicio', () => {
  test.use({ storageState: DUENA });
  for (const [nombre, href] of [['Estudio', '/panel/estudio'], ['Equipo', '/panel/equipo'], ['Galería', '/panel/galeria']] as const) {
    test(`${nombre} se abre desde Ajustes, «Tu página»`, async ({ page }) => {
      await visit(page, '/panel/ajustes');
      const grupo = page.getByRole('region', { name: 'Tu página' });
      await expect(grupo.getByRole('link', { name: /^Ver mi página/ })).toHaveAttribute('target', '_blank');
      await grupo.getByRole('link', { name: new RegExp(`^${nombre}`) }).click();
      await expect(page).toHaveURL(new RegExp(`${href}$`), { timeout: 30_000 });
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    });
  }
});

test.describe('Para celebrar hoy', () => {
  const seccion = (page: Page) => page.getByRole('region', { name: /^Para celebrar hoy/ });
  const alumna = (page: Page, nombre: RegExp) => seccion(page).getByRole('button', { name: nombre });
  const hora = () => timeLabel(datosDelInicio().claseDeHoy.hora);

  test.describe('Gerencia', () => {
    test.use({ storageState: DUENA });
    test('quién viene por primera vez, quién llega a una meta y quién cumple años, venga o no', async ({ page }) => {
      await visit(page, '/panel');
      await expect(alumna(page, /^Regina/)).toHaveAccessibleName(`Regina, Primera clase, ${hora()}`);
      await expect(alumna(page, /^Marisol/)).toHaveAccessibleName(`Marisol, Su clase 10, ${hora()}`);
      await expect(alumna(page, /^Valentina/)).toHaveAccessibleName(`Valentina, Cumple años, ${hora()}`);
      await expect(alumna(page, /^Gabriela/)).toHaveAccessibleName('Gabriela, Cumple años, No viene hoy');
      // Quien no viene va al final, después de todas las que vienen.
      const textos = await seccion(page).getByRole('listitem').allInnerTexts();
      const ultimaQueViene = textos.findLastIndex((t) => /\d:\d\d\s[AP]M/.test(t)); // `\s`: la hora lleva un espacio que no parte.
      expect(ultimaQueViene).toBeGreaterThanOrEqual(0);
      expect(textos.findIndex((t) => t.includes('No viene hoy'))).toBeGreaterThan(ultimaQueViene);
      await revisarAccesibilidad(page);
    });
    test('su seña y su hora caben en un renglón, y dos alumnas seguidas no se leen como una línea', async ({ page }, info) => {
      await visit(page, '/panel/muestrario/inicio?estado=celebrar-muchas');
      const computadora = info.project.name === 'computadora';
      // En celular y tableta, 104 por alumna con 92 para el texto: entre dos señas seguidas quedan 12. En computadora cada parte
      // guarda 92 para el texto y 8 de aire (ELECCIONES-P9, vuelta 4; p9-inicio.css:86-100).
      const minimo = computadora ? 8 : 12;
      for (const width of computadora ? [1024, 1280, 1440] : [390, 768]) {
        await page.setViewportSize({ width, height: 900 });
        // «ancha»: la letra 6 % más ancha, como la de Linux en la CI (la prueba del dibujo hace lo mismo): aquí se ve lo que allá.
        for (const [letra, ancha] of [['normal', false], ['normal', true], ['mas-grande', false], ['mas-grande', true]] as const) {
          await page.evaluate((l) => void (document.documentElement.dataset.letra = l), letra);
          const medida = await seccion(page).evaluate((s, ancha) => {
            const spans = [...s.querySelectorAll<HTMLElement>('li button > span:not(:first-child)')];
            for (const t of spans) t.style.fontSize = ancha ? `${parseFloat(getComputedStyle(t).fontSize) * 1.06}px` : '';
            const textos = [...s.querySelectorAll('li')].map((li, alumna) => {
              const ver = document.createTreeWalker(li, NodeFilter.SHOW_TEXT);
              const r: { alumna: number; t: string; rs: DOMRect[] }[] = [];
              while (ver.nextNode()) {
                const rango = document.createRange();
                rango.selectNodeContents(ver.currentNode);
                r.push({ alumna, t: ver.currentNode.textContent!, rs: [...rango.getClientRects()] });
              }
              return r;
            }).flat();
            for (const t of spans) t.style.fontSize = '';
            const partidos = textos.filter(({ t, rs }) => /^(Primera clase|Su clase|Cumple|No viene|\d+:)/.test(t) && rs.length > 1).map(({ t }) => t);
            const sueltos = textos.flatMap(({ alumna, rs }) => rs.map((r) => ({ alumna, r })));
            // Lo más cerca que quedan dos textos de alumnas distintas a la misma altura.
            let aire = Infinity;
            for (const x of sueltos)
              for (const y of sueltos)
                if (x.alumna < y.alumna && Math.min(x.r.bottom, y.r.bottom) - Math.max(x.r.top, y.r.top) > 4) aire = Math.min(aire, Math.max(x.r.left, y.r.left) - Math.min(x.r.right, y.r.right));
            return { senas: textos.filter(({ t }) => /^(Primera clase|Su clase.100)$/.test(t)).length, partidos, aire };
          }, ancha);
          const caso = `${width}, ${letra}${ancha ? ', letra 6 % más ancha' : ''}`;
          expect(medida.senas, caso).toBeGreaterThanOrEqual(3);
          expect(medida.partidos, caso).toEqual([]);
          expect(medida.aire, caso).toBeGreaterThanOrEqual(minimo);
        }
      }
    });
    test('en computadora llenan el ancho de su tarjeta: cinco por renglón si cabe, y el renglón que no se llena, al centro', async ({ page, baseURL, isMobile }) => {
      test.skip(isMobile, 'Solo computadora');
      // Círculos chicos (ELECCIONES-P9, aprobación final): cinco si la tira mide 500 o más, cuatro de 400 a 499, tres de 300 a 399, dos con menos.
      const porRenglon = (ancho: number) => (ancho >= 500 ? 5 : ancho >= 400 ? 4 : ancho >= 300 ? 3 : 2);
      for (const menu of ['abierto', 'cerrado'] as const) {
        if (menu === 'cerrado') await page.context().addCookies([{ name: MENU_COOKIE, value: 'cerrado', url: baseURL! }]);
        for (const estado of ['celebrar-una', 'celebrar', 'celebrar-muchas']) {
          await visit(page, `/panel/muestrario/inicio?estado=${estado}`);
          for (const width of [1024, 1280, 1440]) {
            await page.setViewportSize({ width, height: 900 });
            const m = await seccion(page).evaluate((s) => {
              const ul = s.querySelector('ul')!.getBoundingClientRect();
              const filas: DOMRect[][] = [];
              for (const li of s.querySelectorAll('li')) {
                const r = li.getBoundingClientRect();
                const fila = filas.find((f) => Math.abs(f[0].top - r.top) < 2);
                if (fila) fila.push(r);
                else filas.push([r]);
              }
              const circulo = s.querySelector('li [aria-hidden], li img')!.getBoundingClientRect();
              return { ancho: ul.width, circulo: circulo.width, filas: filas.map((f) => ({ n: f.length, izq: f[0].left - ul.left, der: ul.right - f[f.length - 1].right, partes: f.map((r) => r.width) })) };
            });
            const caso = `${width}, menú ${menu}, ${estado} (la tira mide ${Math.round(m.ancho)})`;
            const n = porRenglon(m.ancho);
            if (width >= 1280) expect(n, caso).toBe(5);
            for (const [i, f] of m.filas.entries()) {
              // Todas las partes iguales; la fila llena va de orilla a orilla y la que no se llena, al centro.
              for (const w of f.partes) expect(Math.abs(w - m.ancho / n), caso).toBeLessThan(1);
              expect(Math.abs(f.izq - f.der), `${caso}, renglón ${i + 1}`).toBeLessThanOrEqual(1);
              if (i < m.filas.length - 1) expect(f.n, `${caso}, renglón ${i + 1}`).toBe(n);
            }
            // El círculo, la mitad de su parte, entre 48 y 64.
            expect(m.circulo, caso).toBeGreaterThanOrEqual(47.5);
            expect(m.circulo, caso).toBeLessThanOrEqual(64.5);
          }
        }
      }
    });
    test('en computadora bajan de renglón: ninguna se sale de su tarjeta', async ({ page, isMobile }) => {
      test.skip(isMobile, 'Solo computadora');
      await page.setViewportSize({ width: 1024, height: 768 });
      await visit(page, '/panel/muestrario/inicio?estado=celebrar-muchas');
      const tarjeta = (await seccion(page).boundingBox())!;
      for (const una of await seccion(page).getByRole('button').all()) {
        const caja = (await una.boundingBox())!;
        expect(caja.x).toBeGreaterThanOrEqual(tarjeta.x);
        expect(caja.x + caja.width).toBeLessThanOrEqual(tarjeta.x + tarjeta.width);
      }
    });
    test('en el teléfono se deslizan de lado, sin mover la página, y con el teclado se llega a todas', async ({ page, isMobile }) => {
      test.skip(!isMobile, 'Solo teléfono');
      await page.setViewportSize({ width: 390, height: 844 });
      await visit(page, '/panel/muestrario/inicio?estado=celebrar-muchas');
      const todas = seccion(page).getByRole('button');
      await expect(todas.last()).not.toBeInViewport();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      await todas.first().focus();
      for (const una of (await todas.all()).slice(1)) {
        await page.keyboard.press('Tab');
        await expect(una).toBeFocused();
        await expect(una).toBeInViewport({ ratio: 1 });
      }
    });
  });

  test.describe('Coach', () => {
    test.use({ storageState: COACH_INICIO });
    test('solo las que vienen a sus clases', async ({ page }) => {
      await visit(page, '/panel');
      for (const nombre of [/^Regina/, /^Marisol/, /^Valentina/]) await expect(alumna(page, nombre)).toBeVisible();
      await expect(seccion(page).getByText('No viene hoy')).toHaveCount(0);
      await expect(alumna(page, /^Gabriela/)).toHaveCount(0);
    });
  });
});

test.describe('Las clases de hoy', () => {
  /** La clase de hoy de la coach del Inicio (Valeria), que ya empezó: su liga en esta sección, por su dirección («Pasa lista», de «Te esperan», lleva a la misma). */
  const suya = (page: Page) => page.locator(`section[aria-labelledby="ini-clases"] a[href="${hrefDeClase({ id: datosDelInicio().claseDeHoy.id, localDate: datosDelInicio().hoy })}"]`);
  const titulo = (proyecto: string) => (proyecto === 'computadora' ? 'Las clases de hoy' : 'Las clases que siguen');

  test.describe('Gerencia', () => {
    test.use({ storageState: DUENA });
    test('las de hoy, con su coach, y a dónde lleva cada una', async ({ page }, info) => {
      await visit(page, '/panel');
      const { claseDeHoy, hoy } = datosDelInicio();
      const seccion = page.getByRole('region', { name: titulo(info.project.name), exact: true });
      await expect(seccion).toBeVisible();
      // Dura 50 minutos: si la corrida pasa de ahí, en celular ya no sale.
      const sigueEnPie = Date.now() < studioInstant(hoy, claseDeHoy.hora).getTime() + 45 * 60_000;
      if (info.project.name === 'computadora' || sigueEnPie) {
        await expect(suya(page)).toBeVisible();
        await expect(suya(page)).toHaveAccessibleName(new RegExp(`^${timeLabel(claseDeHoy.hora)}, con Valeria, `));
      }
      if (info.project.name === 'computadora') {
        await expect(seccion.getByRole('link', { name: 'Ver la semana' })).toHaveAttribute('href', HREF_SEMANA);
        await expect(seccion.getByRole('link', { name: /^Ver / })).toHaveCount(1);
        return;
      }
      // En celular, «Ver todo el día» solo mientras quede alguna en pie: a la hora que corra la prueba puede que ya hayan
      // terminado todas (o que hoy no haya), y entonces la página dice «Ya terminaron…» o «Hoy no hay clases.» en su lugar.
      const enPie = (await seccion.locator('[data-vacio]').filter({ visible: true }).count()) === 0;
      await expect(seccion.getByRole('link', { name: /^Ver / })).toHaveCount(enPie ? 1 : 0);
      if (enPie) await expect(seccion.getByRole('link', { name: 'Ver todo el día' })).toHaveAttribute('href', hrefDelDia(hoy));
      else await expect(seccion.getByText(/^(Ya terminaron las clases de hoy|Hoy no hay clases)\.$/)).toBeVisible();
    });
  });

  test.describe('Coach', () => {
    test.use({ storageState: COACH_INICIO });
    test('solo las suyas, con sus alumnas', async ({ page }, info) => {
      await visit(page, '/panel');
      const seccion = page.getByRole('region', { name: 'Tus clases de hoy', exact: true });
      await expect(seccion).toBeVisible();
      // Además de la suya, las del horario si hoy le toca turno (en la semilla, la tarde del lunes y la mañana del miércoles):
      // todas de Valeria, ninguna de otra coach; la suya, con sus 5 alumnas.
      const d = datosDelInicio();
      const suyas = new Set(d.deValeriaHoy.map((id) => hrefDeClase({ id, localDate: d.hoy })));
      await expect(seccion.locator(`li a[href="${hrefDeClase({ id: d.claseDeHoy.id, localDate: d.hoy })}"]`)).toHaveAttribute('aria-label', /^\d+:\d\d [AP]M, 5 alumnas\b/);
      const hrefs = await seccion.locator('li a').evaluateAll((els) => els.map((e) => e.getAttribute('href')));
      expect(hrefs.filter((h) => !suyas.has(h!)), 'clases de otra coach en «Tus clases de hoy»').toEqual([]);
      await expect(seccion.getByRole('link', { name: 'Ver todo el día' })).toHaveCount(0);
      await expect(seccion.getByRole('link', { name: 'Ver la semana' })).toHaveCount(info.project.name === 'computadora' ? 1 : 0);
    });
  });

  test.describe('a una hora fija', () => {
    test.use({ storageState: DUENA });
    test('en celular, las que no han terminado; en computadora, todas', async ({ page }, info) => {
      await visit(page, '/panel/muestrario/inicio?estado=hoy&que=terminadas');
      const seccion = page.getByRole('region', { name: titulo(info.project.name), exact: true });
      const enCompu = info.project.name === 'computadora';
      await expect(seccion.getByRole('listitem')).toHaveCount(enCompu ? 6 : 0);
      await expect(seccion.getByText('Ya terminaron las clases de hoy.')).toBeVisible({ visible: !enCompu });
      await visit(page, '/panel/muestrario/inicio?estado=hoy&que=sin-lista');
      if (enCompu) await expect(seccion.getByRole('link', { name: '9:00 AM, con José, 5 de 5, Ya terminó' })).toBeVisible();
      await visit(page, '/panel/muestrario/inicio?estado=hoy&que=cancelada');
      await expect(seccion.getByRole('listitem')).toHaveCount(6);
      await expect(seccion.getByRole('link', { name: '10:00 AM, con José, Cancelada' })).toBeVisible();
      await revisarAccesibilidad(page);
      // A la coach, su cancelada conserva «3 alumnas» (bloque 9): bajo la hora en celular y tableta; en computadora, arriba de «Cancelada».
      await visit(page, '/panel/muestrario/inicio?estado=hoy&que=cancelada&quien=coach');
      const suya = page.getByRole('region', { name: 'Tus clases de hoy', exact: true }).getByRole('link', { name: '10:00 AM, 3 alumnas, Cancelada' });
      await expect(suya).toBeVisible();
      const [hora, alumnas, cancelada] = await Promise.all(['10:00', '3 alumnas', 'Cancelada'].map((t) => suya.getByText(t, { exact: true }).filter({ visible: true }).boundingBox()));
      if (enCompu) expect(alumnas!.y + alumnas!.height).toBeLessThanOrEqual(cancelada!.y + 1);
      else expect(alumnas!.y).toBeGreaterThanOrEqual(hora!.y + hora!.height - 1);
    });
    // Decisión del usuario en el J3: tachados cada uno a su altura, con la raya de 1.5 del dibujo, en carbón; «10:00» apagado
    // (.55, por contraste) y «AM» en su gris entero (2026-12-12: a .55 daba 2.4:1); a la coach, con sus alumnas (3 en el muestrario).
    test('la cancelada: la hora tachada pieza por pieza, el número apagado y «AM» en su gris', async ({ page }, info) => {
      for (const quien of ['estudio', 'coach'] as const) {
        await visit(page, `/panel/muestrario/inicio?estado=hoy&que=cancelada&quien=${quien}`);
        const region = page.getByRole('region', { name: quien === 'coach' ? 'Tus clases de hoy' : titulo(info.project.name), exact: true });
        const clase = region.getByRole('link', { name: quien === 'coach' ? '10:00 AM, 3 alumnas, Cancelada' : '10:00 AM, con José, Cancelada' });
        await expect(clase).toBeVisible();
        // La hora (en la foto de la coach va su inicial, también en serif).
        const hora = clase.locator('b.font-heading').filter({ visible: true, hasText: '10:00' });
        await expect(hora, quien).toHaveCount(1);
        await expect(hora, quien).toHaveCSS('opacity', '1');
        const piezas = hora.locator(':scope > span');
        await expect(piezas, quien).toHaveText(['10:00', 'AM']);
        // `text-ink/55` sale como `color-mix(…)`: Chromium lo da en oklab o en rgba según la versión; se mira el .55 del final.
        await expect(piezas.first(), quien).toHaveCSS('color', /[/,] 0\.55\)$/);
        await expect(piezas.last(), quien).toHaveCSS('opacity', '1');
        await expect(piezas.last(), quien).toHaveCSS('color', 'rgba(44, 44, 44, 0.75)'); // su gris (`--ink-soft`), sin apagar
        for (const pieza of await piezas.all()) {
          await expect(pieza, quien).toHaveCSS('text-decoration-line', 'line-through');
          await expect(pieza, quien).toHaveCSS('text-decoration-thickness', '1.5px');
          await expect(pieza, quien).toHaveCSS('text-decoration-color', 'rgb(44, 44, 44)');
        }
        if (quien === 'coach') await expect(clase.getByText('3 alumnas', { exact: true }).filter({ visible: true })).toBeVisible();
      }
      // En la tarjeta angosta de 1024 la hora mide 22: ya no es letra grande y pide 4.5:1, así que el número sube a .7
      // (decisión del usuario del 2026-12-12). «AM» y la raya, igual que arriba.
      if (info.project.name !== 'computadora') return;
      await page.setViewportSize({ width: 1024, height: 768 });
      await visit(page, '/panel/muestrario/inicio?estado=hoy&que=cancelada&quien=estudio');
      const region = page.getByRole('region', { name: titulo(info.project.name), exact: true });
      const numero = region
        .getByRole('link', { name: '10:00 AM, con José, Cancelada' })
        .locator('b.font-heading')
        .filter({ visible: true, hasText: '10:00' })
        .locator(':scope > span')
        .first();
      await expect(numero).toHaveCSS('font-size', '22px');
      await expect(numero).toHaveCSS('color', /[/,] 0\.7\)$/);
    });
    test('en tableta, de dos en dos con 12; la que sobra, al centro y del mismo ancho; «Ver todo el día» abajo, al centro', async ({ page, isMobile }) => {
      test.skip(!isMobile, 'Solo teléfono');
      const tarjetas = (p: Page) => p.getByRole('region', { name: 'Las clases que siguen', exact: true }).locator('li > a');
      await page.setViewportSize({ width: 768, height: 1024 });
      await visit(page, '/panel/muestrario/inicio?estado=hoy&que=normal');
      await quieta(page);
      const seccion = page.getByRole('region', { name: 'Las clases que siguen', exact: true });
      const cajas = await tarjetas(page).evaluateAll((as) => as.map((a) => a.getBoundingClientRect().toJSON() as DOMRect));
      expect(cajas.length).toBeGreaterThanOrEqual(2);
      for (let i = 0; i + 1 < cajas.length; i += 2) {
        const [a, b] = [cajas[i], cajas[i + 1]];
        expect(Math.abs(a.top - b.top), `renglón ${i / 2}`).toBeLessThan(0.5);
        expect(Math.abs(a.height - b.height), `renglón ${i / 2}: el mismo alto`).toBeLessThan(0.5);
        expect(Math.round(b.left - a.right), `renglón ${i / 2}`).toBe(12);
      }
      // La foto de la coach sí cabe a 768; «Ver todo el día», después de las tarjetas y al centro.
      expect(await seccion.locator('[data-foto]').filter({ visible: true }).count()).toBeGreaterThan(0);
      const dia = seccion.getByRole('link', { name: 'Ver todo el día' });
      await expect(dia).toHaveCount(1);
      const [liga, caja] = await Promise.all([dia.boundingBox(), seccion.boundingBox()]);
      expect(liga!.y).toBeGreaterThan(Math.max(...cajas.map((c) => c.bottom)));
      expect(Math.abs(liga!.x + liga!.width / 2 - (caja!.x + caja!.width / 2))).toBeLessThan(1);

      // A la coach, tres: la tercera, sola en su renglón, al centro y del mismo ancho que las otras.
      await visit(page, '/panel/muestrario/inicio?estado=hoy&que=normal&quien=coach');
      await quieta(page);
      const suyas = await page.getByRole('region', { name: 'Tus clases de hoy', exact: true }).locator('li > a').evaluateAll((as) => as.map((a) => a.getBoundingClientRect().toJSON() as DOMRect));
      expect(suyas).toHaveLength(3);
      const caja3 = (await page.getByRole('region', { name: 'Tus clases de hoy', exact: true }).boundingBox())!;
      expect(Math.abs(suyas[2].width - suyas[0].width)).toBeLessThan(0.5);
      expect(suyas[2].top).toBeGreaterThan(suyas[0].bottom);
      expect(Math.abs(suyas[2].left + suyas[2].width / 2 - (caja3.x + caja3.width / 2))).toBeLessThan(1);

      // A 600 dos no caben con la foto: se va la foto.
      await page.setViewportSize({ width: 600, height: 1024 });
      await visit(page, '/panel/muestrario/inicio?estado=hoy&que=normal');
      await expect(seccion.locator('li > a')).not.toHaveCount(0);
      expect(await seccion.locator('[data-foto]').filter({ visible: true }).count()).toBe(0);

      // Ya terminadas todas: ni la lista ni «Ver todo el día».
      await page.setViewportSize({ width: 768, height: 1024 });
      await visit(page, '/panel/muestrario/inicio?estado=hoy&que=terminadas');
      await expect(seccion.locator('li > a').filter({ visible: true })).toHaveCount(0);
      await expect(seccion.getByRole('link', { name: 'Ver todo el día' })).toHaveCount(0);
      await expect(seccion.getByText('Ya terminaron las clases de hoy.')).toBeVisible();
    });
    test('nada se corta ni se encima, con nombres largos, en ningún ancho ni con la letra «Más grande»', async ({ page }, info) => {
      const anchos = info.project.name === 'computadora' ? [1024, 1280, 1440] : [320, 390, 768];
      for (const que of ['largo', 'terminadas', 'sin-lista', 'cancelada']) {
        for (const quien of ['estudio', 'coach']) {
          await visit(page, `/panel/muestrario/inicio?estado=hoy&que=${que}&quien=${quien}`);
          // Cuánto debe haber a la vista: si no, la medida pasaría sin medir nada. Terminadas, en celular va solo la frase.
          const soloLaFrase = (que === 'terminadas' || que === 'sin-lista') && info.project.name !== 'computadora';
          const aLaVista = { clases: soloLaFrase ? 0 : quien === 'coach' ? 3 : 6, frases: soloLaFrase ? 1 : 0, dias: quien === 'coach' ? 7 : 0 };
          for (const letra of ['normal', 'mas-grande']) {
            await page.evaluate((l) => void (document.documentElement.dataset.letra = l), letra);
            for (const width of anchos) {
              await page.setViewportSize({ width, height: 900 });
              expect(await medir(page), `${que}, ${quien}, ${width}, ${letra}`).toEqual({ aLaVista, malos: [] });
            }
          }
        }
      }
    });
    // El Inicio con algo cerrado (ELECCIONES-P9, 2B): el renglón del candado, medido contra el dibujo (p9b-cerrado.css; las
    // medidas, de prueba-p9-2b.cjs con P9B_MEDIDAS=1). El muestrario va a la hora del dibujo: pasa a cualquier hora y día.
    test('lo cerrado: el renglón del candado en una línea, la mañana arriba y lo demás abajo, a 390, 768 y 1280', async ({ page }, info) => {
      const enCompu = info.project.name === 'computadora';
      const CASOS = [
        // `clases`: las que se ven en celular y tableta (solo las que no han terminado) y en computadora (todas las que siguen en pie).
        { que: 'manana', donde: 'arriba', texto: 'La mañana está cerrada.', clases: [3, 3] },
        { que: 'tarde', donde: 'abajo', texto: 'La tarde está cerrada.', clases: [3, 3] },
        { que: 'desde', donde: 'abajo', texto: 'Hoy quedó cerrado desde las 9:00 AM.', clases: [1, 1] },
        // Ya en la tarde: en celular y tableta, «Ya terminaron las clases de hoy.» y el renglón debajo.
        { que: 'tarde&hora=pm', donde: 'abajo', texto: 'La tarde está cerrada.', clases: [0, 3] },
      ] as const;
      for (const width of enCompu ? [1280] : [390, 768]) {
        await page.setViewportSize({ width, height: 900 });
        for (const c of CASOS) {
          await visit(page, `/panel/muestrario/inicio?estado=hoy&que=${c.que}`);
          const seccion = page.locator('section[aria-labelledby="ini-clases"]');
          const renglon = seccion.locator('[data-cierre]');
          const nom = `${c.que}, ${width}`;
          await expect(renglon, nom).toHaveText(c.texto);
          await expect(renglon, nom).toHaveAttribute('data-cierre', c.donde);
          // El candado es adorno: lo dice el texto.
          await expect(renglon.locator('svg'), nom).toHaveAttribute('aria-hidden', 'true');
          await quieta(page);
          const m = await seccion.evaluate((sec) => {
            const R = (el: Element) => el.getBoundingClientRect();
            const cer = sec.querySelector('[data-cierre]')!, cs = getComputedStyle(cer);
            const tarjetas = [...sec.querySelectorAll('li > a, [data-vacio]')].map(R).filter((r) => r.width > 0);
            return {
              sec: R(sec).toJSON() as DOMRect, tit: R(sec.firstElementChild!).toJSON() as DOMRect, cer: R(cer).toJSON() as DOMRect,
              svg: R(cer.querySelector('svg')!).toJSON() as DOMRect, sp: R(cer.querySelector('span')!).toJSON() as DOMRect,
              tarjetas: tarjetas.map((r) => r.toJSON() as DOMRect), clases: [...sec.querySelectorAll('li > a')].filter((a) => R(a).width > 0).length,
              lh: parseFloat(cs.lineHeight), fs: cs.fontSize, bt: cs.borderTopWidth, bb: cs.borderBottomWidth,
              ancho: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            };
          });
          const cerca = (v: number, esperado: number, que: string, tol = 0.6) => expect(Math.abs(v - esperado), `${nom}: ${que} (${v.toFixed(1)})`).toBeLessThanOrEqual(tol);
          expect(m.clases, nom).toBe(c.clases[width === 1280 ? 1 : 0]);
          expect(m.fs, nom).toBe('14px');
          expect(m.sp.height, `${nom}: en una línea`).toBeLessThanOrEqual(m.lh * 1.2);
          expect(m.ancho, `${nom}: nada se sale a lo ancho`).toBeLessThanOrEqual(0);
          cerca(m.svg.width, 18, 'el candado');
          cerca(m.sp.left - m.svg.right, 8, 'del candado al texto');
          const primera = m.tarjetas[0], ultima = m.tarjetas.at(-1)!;
          if (width === 1280) {
            // A lo ancho de la lista: 24 de la orilla de la tarjeta; arriba, bajo el título con su línea abajo; abajo, al pie con la línea arriba.
            cerca(m.svg.left - m.sec.left, 24, 'desde la orilla');
            if (c.donde === 'arriba') {
              expect([m.bt, m.bb], nom).toEqual(['0px', '1px']);
              cerca(m.cer.top - m.sec.top, 64, 'desde arriba de la tarjeta');
              cerca(primera.top, m.cer.bottom, 'pegado a la primera clase');
            } else {
              expect([m.bt, m.bb], nom).toEqual(['1px', '0px']);
              cerca(m.sec.bottom - m.cer.bottom, 8, 'sobre la orilla de abajo');
              cerca(m.cer.top, ultima.bottom, 'pegado a la última clase');
            }
          } else {
            if (width === 768) cerca(m.svg.left - m.sec.left, m.sec.right - m.sp.right, 'al centro', 1.5);
            else cerca(m.svg.left - m.tit.left, 4, 'a 4 del margen');
            if (c.donde === 'arriba') {
              cerca(m.cer.top - m.tit.bottom, 14, 'del título');
              cerca(primera.top - m.cer.bottom, 12, 'a la primera tarjeta');
            } else cerca(m.cer.top - ultima.bottom, 22, 'de la última tarjeta');
          }
        }
        // A la coach de la mañana, con la mañana cerrada, el renglón solo, con candado; con la tarde cerrada, nada.
        await visit(page, '/panel/muestrario/inicio?estado=hoy&que=manana&quien=coach');
        const suya = page.getByRole('region', { name: 'Tus clases de hoy', exact: true });
        await expect(suya.locator('[data-vacio]')).toHaveText('La mañana está cerrada.');
        await expect(suya.locator('[data-vacio] .lucide-lock')).toHaveCount(1);
        await expect(suya.locator('[data-cierre], li')).toHaveCount(0);
        await visit(page, '/panel/muestrario/inicio?estado=hoy&que=tarde&quien=coach');
        await expect(suya.locator('li')).toHaveCount(3);
        await expect(suya.locator('[data-cierre], [data-vacio]')).toHaveCount(0);
        // El día cerrado: la frase de la foto y la sección; el candado, solo en la sección. Todas canceladas: sin candado.
        await visit(page, '/panel/muestrario/inicio?estado=hoy&que=cerrado');
        await expect(page.getByText('Hoy el estudio está cerrado.').filter({ visible: true })).toHaveCount(2);
        await expect(page.locator('main .lucide-lock').filter({ visible: true })).toHaveCount(1);
        await visit(page, '/panel/muestrario/inicio?estado=hoy&que=canceladas');
        await expect(page.locator('section[aria-labelledby="ini-clases"] [data-vacio]')).toHaveText('Hoy no hay clases.');
        await expect(page.locator('main .lucide-lock')).toHaveCount(0);
      }
      await revisarAccesibilidad(page);
    });
    // Los estados que faltaban (2B, 2026-12-12; prueba-p9-2b.cjs): F, la tarde cerrada sin ninguna clase en pie; G, el día cerrado
    // y la que quedó es de otra coach (la a): desde qué hora); H, los dos turnos cerrados con una ya empezada. La coach de la tarde
    // es Mary Tere (`coach=tarde`).
    test('lo cerrado, F, G, H e I: lo que dice cada uno, y el renglón largo en una línea o en dos parejas', async ({ page }, info) => {
      const enCompu = info.project.name === 'computadora';
      const T = '&quien=coach&coach=tarde';
      const CASOS = [
        { que: 'tarde' + T, frase: 'Hoy no das clases.', sola: 'La tarde está cerrada.' },
        { que: 'solatarde', frase: 'Hoy no hay clases.', sola: 'La tarde está cerrada.' },
        { que: 'desde' + T, frase: 'Hoy no das clases.', sola: 'Hoy quedó cerrado desde las 9:00 AM.' },
        { que: 'turnos' + T, frase: 'Hoy no das clases.', sola: 'Hoy quedó cerrado desde las 9:00 AM.' },
        { que: 'turnos', frase: '1 clase', renglon: 'Hoy quedó cerrado desde las 9:00 AM.' },
        { que: 'turnos2&hora=pm', frase: '1 clase', renglon: 'Hoy quedó cerrado desde las 7:00 PM.' },
        { que: 'turnos2&hora=pm' + T, frase: '1 clase', renglon: 'Hoy quedó cerrado desde las 7:00 PM.' },
        { que: 'turnos2&hora=pm&quien=coach', frase: 'Hoy no das clases.', sola: 'La mañana está cerrada.' },
        // Grupo I (2026-12-12): la mañana y la tarde cerradas, cada una con la suya en pie. Desde después de la última en pie;
        // a José, su clase y «La mañana está cerrada.» arriba.
        { que: 'dos&hora=pm', frase: '2 clases', renglon: 'Hoy quedó cerrado desde las 7:00 PM.', lis: 2 },
        { que: 'dos&hora=pm' + T, frase: '1 clase', renglon: 'Hoy quedó cerrado desde las 7:00 PM.' },
        { que: 'dos&hora=pm&quien=coach', frase: '1 clase', renglon: 'La mañana está cerrada.', donde: 'arriba' },
      ];
      for (const width of enCompu ? [1280, 1024] : [390, 768]) {
        await page.setViewportSize({ width, height: 900 });
        for (const c of CASOS) {
          await visit(page, `/panel/muestrario/inicio?estado=hoy&que=${c.que}`);
          const nom = `${c.que}, ${width}`;
          const seccion = page.locator('section[aria-labelledby="ini-clases"]');
          await expect(page.getByText(c.frase).filter({ visible: true }).first(), nom).toBeVisible();
          await expect(page.getByText('Hoy el estudio está cerrado.'), nom).toHaveCount(0);
          // «Ver todo el día»: sin clases, no; a la coach, nunca; en computadora va «Ver la semana».
          await expect(seccion.getByText('Ver todo el día').filter({ visible: true }), nom).toHaveCount(c.sola || c.que.includes('quien=coach') || width >= 1024 ? 0 : 1);
          if (c.renglon) {
            await expect(seccion.locator('[data-cierre]'), nom).toHaveText(c.renglon);
            await expect(seccion.locator('[data-cierre]'), nom).toHaveAttribute('data-cierre', c.donde ?? 'abajo');
            await expect(seccion.locator('li'), nom).toHaveCount(c.lis ?? 1);
            continue;
          }
          const vacio = seccion.locator('[data-vacio]').filter({ visible: true });
          await expect(vacio, nom).toHaveCount(1);
          await expect(vacio, nom).toHaveText(c.sola!.replace(/ (\d+:\d\d) (AM|PM)/, ' $1 $2'));
          await expect(vacio.locator('.lucide-lock'), nom).toHaveCount(1);
          await expect(seccion.locator('li, [data-cierre]'), nom).toHaveCount(0);
          // El largo: en una línea, o en dos parejas («Hoy quedó cerrado / desde las 9:00 AM.»), nunca tres; nada se sale.
          const m = await vacio.evaluate((v) => {
            const p = v.querySelector('p')!, r = document.createRange();
            r.selectNodeContents(p);
            const filas: Record<number, number> = {};
            for (const x of r.getClientRects()) filas[Math.round(x.top)] = (filas[Math.round(x.top)] ?? 0) + x.width;
            return { filas: Object.values(filas), ancho: document.documentElement.scrollWidth - document.documentElement.clientWidth, sale: p.getBoundingClientRect().right > v.getBoundingClientRect().right + 0.5 };
          });
          expect(m.filas.length, `${nom}: renglones`).toBeLessThanOrEqual(c.sola!.length > 30 ? 2 : 1);
          if (m.filas.length === 2) expect(Math.abs(m.filas[0] - m.filas[1]), `${nom}: parejas`).toBeLessThan(60);
          if (width === 1280 || width === 768) expect(m.filas.length, `${nom}: en una línea`).toBe(1);
          expect(m.ancho, nom).toBeLessThanOrEqual(0);
          expect(m.sale, nom).toBe(false);
        }
      }
      await revisarAccesibilidad(page);
    });
  });
});

/**
 * Cuántas clases, frases de vacío y días de la semana hay a la vista, y (`malos`) los textos que se salen de su tarjeta o de su
 * píldora, que tapan a otro de ahí mismo o que no tienen letra que medir.
 */
const medir = (page: Page) =>
  page.evaluate(() => {
    const malos: string[] = [];
    const TIPOS = { clases: 'main section li > a', frases: 'main section [data-vacio]', dias: 'main section [data-dia]' };
    const aLaVista = { clases: 0, frases: 0, dias: 0 };
    for (const caja of document.querySelectorAll(Object.values(TIPOS).join())) {
      const c = caja.getBoundingClientRect();
      if (!c.width) continue;
      for (const tipo of Object.keys(TIPOS) as (keyof typeof TIPOS)[]) if (caja.matches(TIPOS[tipo])) aLaVista[tipo]++;
      const textos: { t: string; r: DOMRect }[] = [];
      const ver = document.createTreeWalker(caja, NodeFilter.SHOW_TEXT);
      while (ver.nextNode()) {
        const rango = document.createRange();
        rango.selectNodeContents(ver.currentNode);
        for (const r of rango.getClientRects()) if (r.width > 1) textos.push({ t: ver.currentNode.textContent!, r });
      }
      if (!textos.length) malos.push('una caja sin texto');
      for (const [i, { t, r }] of textos.entries()) {
        if (r.left < c.left - 0.5 || r.right > c.right + 0.5 || r.top < c.top - 0.5 || r.bottom > c.bottom + 0.5) malos.push(`se sale: ${t}`);
        for (const o of textos.slice(i + 1)) {
          const ancho = Math.min(r.right, o.r.right) - Math.max(r.left, o.r.left);
          const alto = Math.min(r.bottom, o.r.bottom) - Math.max(r.top, o.r.top);
          if (ancho > 1 && alto > 6) malos.push(`se enciman: ${t} y ${o.t}`);
        }
      }
    }
    if (document.documentElement.scrollWidth > innerWidth) malos.push('la página se mueve de lado');
    return { aLaVista, malos };
  });

test.describe('La semana de la coach', () => {
  test.use({ storageState: COACH_INICIO });
  test('siete días con HOY marcado y lo mismo en palabras', async ({ page }) => {
    await visit(page, '/panel');
    const seccion = page.getByRole('region', { name: /^Tu semana · \d+ clases?$/ });
    await expect(seccion).toBeVisible();
    await expect(seccion.locator('[data-dia]')).toHaveCount(7);
    const { hoy } = datosDelInicio();
    await expect(seccion.locator('[data-hoy]')).toHaveText(/^HOY[1-9]\d*$/);
    await expect(seccion.locator('[data-hoy]')).toHaveAttribute('data-dia', hoy);
    await expect(seccion.getByRole('img', { name: 'Tus clases de la semana' })).toBeVisible();
    await expect(seccion.getByText(new RegExp(`^Das clase .*el ${nombreDelDia(hoy)} en la `))).toBeVisible();
  });
  test('sin clases en la semana, lo dice', async ({ page }) => {
    await visit(page, '/panel/muestrario/inicio?estado=hoy&quien=coach&que=vacio');
    await expect(page.getByRole('region', { name: 'Tu semana', exact: true }).getByText('No tienes clases esta semana.')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Tus clases de hoy' }).getByText('Hoy no das clases.')).toBeVisible();
    await revisarAccesibilidad(page);
  });
  test('en tableta la semana vacía va al centro: su ícono y su frase, en un renglón', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Solo teléfono');
    await page.setViewportSize({ width: 768, height: 1024 });
    await visit(page, '/panel/muestrario/inicio?estado=hoy&quien=coach&que=vacio');
    const seccion = page.getByRole('region', { name: 'Tu semana', exact: true });
    const [renglon, tarjeta, icono, frase] = await Promise.all([
      seccion.locator('[data-vacio]').evaluate((el) => {
        const r = document.createRange();
        r.selectNodeContents(el);
        return r.getBoundingClientRect().toJSON() as DOMRect;
      }),
      seccion.locator('[data-vacio]').locator('..').boundingBox(),
      seccion.locator('[data-vacio] > span').boundingBox(),
      seccion.getByText('No tienes clases esta semana.').boundingBox(),
    ]);
    expect(Math.abs(renglon.left + renglon.width / 2 - (tarjeta!.x + tarjeta!.width / 2))).toBeLessThan(1);
    expect(Math.abs(icono!.y + icono!.height / 2 - (frase!.y + frase!.height / 2))).toBeLessThan(1);
  });
  test('los días llenan el renglón: en tableta, óvalos a lo ancho, como el dibujo; en computadora, píldoras paradas', async ({ page }, info) => {
    const tableta = info.project.name === 'telefono';
    await page.setViewportSize({ width: tableta ? 768 : 1024, height: 900 });
    await visit(page, '/panel/muestrario/inicio?estado=hoy&quien=coach&que=normal');
    for (const letra of ['normal', 'mas-grande']) {
      await page.evaluate((l) => void (document.documentElement.dataset.letra = l), letra);
      const m = await page.getByRole('img', { name: 'Tus clases de la semana' }).evaluate((rejilla) => {
        const r = rejilla.getBoundingClientRect();
        const dias = [...rejilla.children].map((d) => d.getBoundingClientRect());
        const huecos = dias.slice(1).map((d, i) => d.left - dias[i].right);
        return { proporcion: dias[0].width / dias[0].height, bordes: [dias[0].left - r.left, r.right - dias[6].right], disparejo: Math.max(...huecos) - Math.min(...huecos) };
      });
      // En tableta, cada una del séptimo del ancho (unos 94 de 68, `.d-sem`, libre-d.css:471; con «Más grande» crecen de alto,
      // no de ancho, y siguen acostadas); en computadora, 42 de 68.
      if (tableta) expect(m.proporcion, letra).toBeGreaterThan(letra === 'normal' ? 1.3 : 1);
      else expect(m.proporcion, letra).toBeLessThan(0.85);
      for (const b of [...m.bordes, m.disparejo]) expect(Math.abs(b), letra).toBeLessThan(0.5);
    }
  });
});

test.describe('Para seguimiento', () => {
  // Las cuentas crecen con las alumnas que siembran otras pruebas: se comprueba que entren las del Inicio (Daniela y Jimena
  // vencen en 3 días; Lorena solo tomó su muestra). Los totales exactos, en tests/inicio-numeros.test.ts.
  for (const [quien, sesion] of [['Gerencia', DUENA], ['Recepción', RECEPCION]] as const) {
    test.describe(quien, () => {
      test.use({ storageState: sesion });
      test('cada grupo con alguien, y lleva a Alumnas con su filtro', async ({ page }) => {
        await visit(page, '/panel');
        const seccion = page.getByRole('region', { name: 'Para seguimiento' });
        const vencen = seccion.getByRole('link', { name: /^\d+ paquetes por vencer$/ });
        expect(parseInt(await vencen.innerText())).toBeGreaterThanOrEqual(2);
        const muestras = seccion.getByRole('link', { name: /^\d+ muestras? sin paquete$/ });
        expect(parseInt(await muestras.innerText())).toBeGreaterThanOrEqual(1);
        await expect(muestras).toHaveAttribute('href', '/panel/alumnas?filtro=solo_muestra');
        await expect(seccion.getByRole('link', { name: /^0 / })).toHaveCount(0);
        await vencen.click();
        await expect(page).toHaveURL(/\/panel\/alumnas\?filtro=vencen_pronto$/);
      });
    });
  }

  test.describe('el alto', () => {
    test.use({ storageState: DUENA });
    test('cada cuadro mide 84, también con un renglón, en «Para seguimiento» y en «Cómo va el estudio»', async ({ page }, info) => {
      await visit(page, '/panel/muestrario/inicio?estado=numeros');
      for (const width of info.project.name === 'telefono' ? [390, 768] : [1024, 1440]) {
        for (const [letra, escala] of [['normal', 1], ['mas-grande', 1.25]] as const) {
          await page.setViewportSize({ width, height: 900 });
          await page.evaluate((l) => void (document.documentElement.dataset.letra = l), letra);
          for (const [nombre, cuantas] of [['Para seguimiento', 4], ['Cómo va el estudio', 5]] as const) {
            const filas = await page.getByRole('region', { name: nombre }).evaluateAll((secciones) =>
              secciones.map((s) =>
                [...s.querySelectorAll('a')].map((a) => {
                  const texto = a.querySelector<HTMLElement>('[data-letrero]')!;
                  return { alto: a.getBoundingClientRect().height, renglones: Math.round(texto.offsetHeight / parseFloat(getComputedStyle(texto).lineHeight)) };
                }),
              ),
            );
            expect(filas).toHaveLength(cuantas); // seguimiento: 3, 2, 1 y 3 grupos; números: 3, 3, 2, 3 y 1
            // Con dos renglones el texto llena justo los 84; si un letrero llega a tres (con «Más grande» en celular), el renglón
            // entero crece con él, sin cortarse. Los de un renglón miden igual que los demás.
            for (const fila of filas) {
              const donde = `${nombre}, ${width}, ${letra}: ${JSON.stringify(fila)}`;
              for (const c of fila) expect(Math.abs(c.alto - fila[0].alto), donde).toBeLessThan(0.5);
              if (Math.max(...fila.map((c) => c.renglones)) <= 2) expect(Math.abs(fila[0].alto / escala - 84), donde).toBeLessThan(1);
              else expect(fila[0].alto / escala, donde).toBeGreaterThan(84);
            }
          }
        }
      }
    });
  });
});

test.describe('Cómo va el estudio', () => {
  for (const [quien, sesion] of [['Gerencia', DUENA], ['Recepción', RECEPCION]] as const) {
    test.describe(quien, () => {
      test.use({ storageState: sesion });
      test('los tres números, los mismos del saludo y de «Para seguimiento», sin dinero', async ({ page }) => {
        await visit(page, '/panel');
        const seccion = page.getByRole('region', { name: 'Cómo va el estudio' });
        await expect(seccion.getByRole('link')).toHaveCount(3);
        const saludo = await page.getByText(/van \d+ de \d+ lugares/).filter({ visible: true }).innerText();
        const lugares = seccion.getByRole('link', { name: `${saludo.match(/van (\d+ de \d+) lugares/)![1]} lugares tomados hoy`, exact: true });
        await expect(lugares).toHaveAttribute('href', `/panel/clases?dia=${datosDelInicio().hoy}`);
        const vencen = await page.getByRole('region', { name: 'Para seguimiento' }).getByRole('link', { name: /por vencer$/ }).innerText();
        await expect(seccion.getByRole('link', { name: /por vencer$/ })).toHaveText(vencen, { useInnerText: true });
        await expect(seccion.getByRole('link', { name: /^\d+ alumnas nuevas$/ })).toHaveAttribute('href', '/panel/alumnas?filtro=nuevas');
        await expect(seccion).not.toContainText('$');
      });
    });
  }

  test.describe('en un renglón', () => {
    // El muestrario no depende de quién entra: con Gerencia. El Inicio de verdad, con Gerencia y con Recepción.
    for (const [quien, sesion, rutas] of [
      ['Gerencia', DUENA, ['/panel', '/panel/muestrario/inicio?estado=numeros']],
      ['Recepción', RECEPCION, ['/panel']],
    ] as const) {
      test.describe(quien, () => {
        test.use({ storageState: sesion });
        test('los tres números en un renglón en todos los anchos, también con la letra «Más grande», y ningún letrero se sale', async ({ page }, info) => {
          const celular = info.project.name === 'telefono';
          // A 1024 con el menú abierto (como abre); «Más grande», en el celular: el de 390 y el más angosto, de 320.
          const anchos: [number, string][] = celular
            ? [[320, 'normal'], [390, 'normal'], [768, 'normal'], [320, 'mas-grande'], [390, 'mas-grande']]
            : [[1024, 'normal'], [1280, 'normal'], [1440, 'normal'], [1024, 'mas-grande']];
          for (const ruta of rutas) {
            await visit(page, ruta);
            if (ruta === '/panel') await inicioListo(page);
            await quieta(page);
            for (const [width, letra] of anchos) {
              await page.setViewportSize({ width, height: 900 });
              // La letra se pone en la página y no con su cookie: la pisaría la que la persona guardó en la base.
              await page.evaluate((l) => void (document.documentElement.dataset.letra = l), letra);
              if (width === 1024) await expect(page.getByRole('button', { name: 'Cerrar el menú' })).toHaveAttribute('aria-expanded', 'true');
              const secciones = await page.getByRole('region', { name: 'Cómo va el estudio' }).evaluateAll((ss) =>
                ss.map((s) => {
                  const lis = [...s.querySelectorAll('li')];
                  const malos: string[] = [];
                  for (const li of lis) {
                    // Su cuadro (el enlace): ni el número ni el letrero se salen de él, ni de lado ni por arriba o por abajo.
                    const caja = li.querySelector('a')!.getBoundingClientRect();
                    for (const el of li.querySelectorAll('b, [data-letrero]')) {
                      const r = document.createRange();
                      r.selectNodeContents(el);
                      const rects = [...r.getClientRects()].filter((q) => q.width > 1);
                      if (rects.some((q) => q.left < caja.left - 0.5 || q.right > caja.right + 0.5 || q.top < caja.top - 0.5 || q.bottom > caja.bottom + 0.5)) {
                        malos.push(`se sale: ${el.textContent}`);
                      }
                      // El número no parte nunca; el letrero parte entre palabras, no dentro de una.
                      if (el.tagName === 'B' && new Set(rects.map((q) => Math.round(q.top))).size > 1) malos.push(`parte: ${el.textContent}`);
                    }
                  }
                  // «lugares tomados hoy», el de la columna ancha (solo con los tres): cuántos renglones, su alto y el de un renglón.
                  const letrero = lis[0]?.querySelector<HTMLElement>('[data-letrero]');
                  let lugares = null;
                  if (lis.length === 3 && letrero?.textContent === 'lugares tomados hoy') {
                    const r = document.createRange();
                    r.selectNodeContents(letrero);
                    lugares = {
                      renglones: new Set([...r.getClientRects()].filter((q) => q.width > 1).map((q) => Math.round(q.top))).size,
                      alto: letrero.getBoundingClientRect().height,
                      unRenglon: parseFloat(getComputedStyle(letrero).lineHeight),
                    };
                  }
                  return {
                    n: lis.length,
                    renglones: new Set(lis.map((li) => Math.round(li.getBoundingClientRect().top))).size,
                    malos,
                    columnas: lis.map((li) => li.getBoundingClientRect().width),
                    cuadros: lis.map((li) => li.querySelector('a')!.getBoundingClientRect().height),
                    numero: lis[0]?.querySelector('b')?.textContent,
                    lugares,
                  };
                }),
              );
              const donde = `${ruta}, ${width}, ${letra}`;
              expect(secciones.length, donde).toBeGreaterThan(0);
              for (const s of secciones) expect({ n: s.n, renglones: s.renglones, malos: s.malos }, donde).toEqual({ n: s.n, renglones: 1, malos: [] });
              if (ruta === '/panel') expect(secciones[0].n, donde).toBe(3);
              const conLugares = secciones.filter((s) => s.lugares);
              expect(conLugares.length, `${donde}: los tres con «lugares tomados hoy»`).toBeGreaterThan(0);
              for (const s of conLugares) {
                const lugares = s.lugares!;
                const aqui = `${donde}: ${JSON.stringify(s)}`;
                // Con letra normal (no a 320, donde parte en dos), «lugares tomados hoy» en un renglón y su columna pide su
                // ancho: unos 120 a 13 px (minmax(max-content,1.25fr), p9-inicio.css:74). En tableta, tres iguales (:126).
                if (letra === 'normal' && width !== 320) {
                  expect(lugares.renglones, aqui).toBe(1);
                  expect(lugares.alto, aqui).toBeLessThanOrEqual(Math.min(20, lugares.unRenglon + 0.5));
                  expect(s.columnas[0], aqui).toBeGreaterThanOrEqual(118);
                }
                if (width === 768) expect(Math.max(...s.columnas) - Math.min(...s.columnas), aqui).toBeLessThanOrEqual(1);
                // Con «Más grande» a 390, «lugares» parte en dos y los tres cuadros miden unos 125 de alto, como antes de que
                // pidiera su ancho. Menos el caso de «118 de 120» y tres cifras del muestrario: el número ensancha la columna y
                // los otros dos letreros achican su letra (CuadroNumero); ahí «lugares» va en un renglón y miden menos.
                if (width === 390 && letra === 'mas-grande' && s.numero !== '118 de 120') {
                  expect(lugares.renglones, aqui).toBe(2);
                  for (const alto of s.cuadros) expect(Math.abs(alto - 125), aqui).toBeLessThanOrEqual(6);
                }
              }
            }
          }
          if (quien === 'Gerencia') {
            await page.evaluate(() => void (document.documentElement.dataset.letra = 'normal'));
            await expect(page.getByRole('region', { name: 'Cómo va el estudio' }).first().getByText('22 de 30', { exact: true })).toHaveCSS('white-space', 'nowrap');
          }
        });
      });
    }
  });

  test.describe('accesibilidad', () => {
    test.use({ storageState: DUENA });
    test('sin problemas, con todo lo de Gerencia a la vista', async ({ page }) => {
      await visit(page, '/panel');
      await inicioListo(page);
      await expect(page.getByRole('region', { name: 'Cómo va el estudio' })).toBeVisible();
      await revisarAccesibilidad(page);
    });
  });
});

test.describe('Lo último', () => {
  for (const [quien, sesion] of [['Gerencia', DUENA], ['Recepción', RECEPCION]] as const) {
    test.describe(quien, () => {
      test.use({ storageState: sesion });
      test('cuatro renglones con su hora en computadora; en celular no sale', async ({ page }, info) => {
        await visit(page, '/panel');
        await expect(page.getByRole('region', { name: 'Cómo va el estudio' })).toBeVisible();
        const seccion = page.getByRole('region', { name: 'Lo último' });
        if (info.project.name !== 'computadora') {
          await expect(seccion).toHaveCount(0);
          return;
        }
        await expect(seccion.getByRole('listitem')).toHaveCount(4);
        for (const cuando of await seccion.locator('time').allInnerTexts()) expect(cuando).toMatch(/^(ahora|hace \d+ (min|h)|\d{1,2}:\d{2} [AP]M)$/);
      });
    });
  }

  test.describe('al volver a leerla', () => {
    test.use({ storageState: DUENA });
    test('«Intentar de nuevo» trae sus renglones y el foco pasa a su título', async ({ page }, info) => {
      test.skip(info.project.name !== 'computadora', 'Solo computadora');
      await visit(page, '/panel/muestrario/inicio?estado=seccion');
      const seccion = page.getByRole('region', { name: 'Lo último' });
      const reintentar = seccion.getByRole('button', { name: 'Intentar de nuevo' });
      await reintentar.focus();
      await page.keyboard.press('Enter');
      await expect(seccion.getByRole('listitem')).toHaveCount(4);
      await expect(reintentar).toHaveCount(0);
      await expect(seccion.getByRole('heading', { name: 'Lo último' })).toBeFocused();
    });
  });
});

test.describe('Las hojas del Inicio', () => {
  // Contestar una pausa y «no se ha enterado» (spec, sección 6). Mariana y Natalia no se contestan: las usan otras pruebas.
  // Ivana y Paulina son para gastarse, solo en computadora (scripts/e2e-inicio.ts).
  test.describe('Las de «Te esperan»', () => {
    const tarjeta = (page: Page, quien: string) => page.getByRole('region', { name: /^Te esperan/ }).getByRole('listitem').filter({ hasText: quien });
    /** Por su marca, no por su papel: con una hoja abierta, lo de atrás no existe para el lector. */
    const tarjetaDe = (page: Page, quien: string) => page.locator('[data-tarjeta]').filter({ hasText: quien });
    const boton = (page: Page, quien: string) => tarjeta(page, quien).getByRole('button', { name: /^(Revisar|Llamarle)/ });
    const hoja = (page: Page) => page.getByRole('dialog');
    const cerrarConLaX = (page: Page) => hoja(page).getByRole('button', { name: 'Cerrar' }).first().click();
    /** La ✕ de la hoja: se llama «Cerrar» y no tiene texto. Desde D-69 (crítica 1, 2026-12-15) está siempre, salvo mientras guarda. */
    const equis = (page: Page) => hoja(page).getByRole('button', { name: 'Cerrar' }).filter({ hasNotText: /\S/ });
    /** Corta las acciones del servidor, como sin internet; devuelve cómo regresarlas. */
    const sinRed = async (page: Page) => {
      await page.route('**/panel', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()));
      return () => page.unroute('**/panel');
    };

    test.describe('Recepción', () => {
      test.use({ storageState: RECEPCION });
      test('«Llamarle»: qué pasó con su clase, su teléfono y a dónde regresa el foco', async ({ page }) => {
        const c = datosDelInicio().claseCancelada;
        await visit(page, '/panel');
        await boton(page, 'Natalia').click();
        const h = page.getByRole('dialog', { name: 'Natalia no se ha enterado', exact: true });
        await expect(h.getByText('Natalia Prueba', { exact: true })).toBeVisible();
        await expect(h.getByRole('heading', { level: 3 })).toContainText(laHora(c.hora).replace(/^las? /, ''));
        // El «·» viaja con lo que sigue: « · con Andrea» no se parte (bloque 9, diferencia 9).
        await expect(h.getByText(/^Se canceló\s·\scon\sAndrea/)).toBeVisible();
        await expect(h.getByRole('link', { name: 'Llamarle a Natalia' })).toHaveAttribute('href', /^tel:\+?\d{10,}$/);
        await expect(h.getByRole('link', { name: 'Escribirle a Natalia por WhatsApp' })).toHaveAttribute('href', /^https:\/\/wa\.me\/\d{12}$/);
        await expect(h.getByText('No le llegó el aviso por correo ni a su app.')).toBeVisible();
        await expect(h.getByRole('button', { name: 'Ya se enteró' })).toBeEnabled();
        // Sin «Cerrar» abajo: la ✕ es la salida (D-69; crítica 1, 2026-12-15).
        await expect(equis(page)).toHaveCount(1);
        await expect(h.getByRole('button', { name: 'Cerrar' })).toHaveCount(1);
        await revisarAccesibilidad(page);
        await equis(page).click();
        await expect(hoja(page)).toHaveCount(0);
        await expect(boton(page, 'Natalia')).toBeFocused();
      });

      test('«Revisar» una pausa: de qué día a qué día, por qué y qué cambia', async ({ page }) => {
        await visit(page, '/panel');
        await boton(page, 'Mariana').click();
        const h = page.getByRole('dialog', { name: 'Mariana pide una pausa' });
        await expect(h.getByText('Quiere congelar su paquete de 8 clases.')).toBeVisible();
        await expect(h.getByText(/^Desde.+8 días.*Hasta/)).toBeVisible();
        await expect(h.getByText('Por viaje', { exact: true })).toBeVisible();
        await expect(h.getByText(/^La pidió (hoy|ayer) a las?\s/)).toBeVisible();
        await expect(h.getByText(/^vencería su paquete; hoy vence el/)).toBeVisible();
        await expect(h.getByText(/reservadas? regresa/)).toHaveCount(0); // No tiene clases esos días.
        // Sus dos botones deciden: lleva la ✕, en la esquina y sin tocar el ícono (ELECCIONES-P10).
        await expect(equis(page)).toBeVisible();
        const [x, icono] = await Promise.all([equis(page).boundingBox(), h.locator('[data-icono]').boundingBox()]);
        expect(x!.x, 'la ✕ en su esquina, sin tocar el ícono').toBeGreaterThanOrEqual(icono!.x + icono!.width);
        // El título no se aparta de la ✕ (def\inicio-clases.cjs:37-39): sin los 36 a cada lado de la pieza común.
        expect(await h.locator('h2').evaluate((e) => getComputedStyle(e.parentElement!).paddingLeft)).toBe('0px');
        await revisarAccesibilidad(page);
        await page.keyboard.press('Escape');
        await expect(hoja(page)).toHaveCount(0);
        await expect(boton(page, 'Mariana')).toBeFocused();
      });

      test('la pausa lleva la ✕ cargando, con sus dos botones apagados, y otra vez después de no poder guardar', async ({ page }) => {
        await visit(page, '/panel');
        // Cargando: la lectura se detiene y al final se corta (no se guarda nada).
        let soltar = () => {};
        const suelta = new Promise<void>((ok) => (soltar = ok));
        await page.route('**/panel', async (r) => {
          if (r.request().method() !== 'POST') return r.continue();
          await suelta;
          await r.abort();
        });
        await boton(page, 'Mariana').click();
        await expect(hoja(page).getByRole('button', { name: 'Aceptar la pausa' })).toBeDisabled();
        await expect(hoja(page).getByRole('button', { name: 'No se puede' })).toBeDisabled();
        await expect(equis(page)).toBeVisible();
        soltar();
        await page.unrouteAll({ behavior: 'wait' });
        await page.keyboard.press('Escape');
        await expect(hoja(page)).toHaveCount(0);
        // Sin poder guardar: el error, y sus dos botones con la ✕ otra vez.
        await boton(page, 'Mariana').click();
        await expect(hoja(page).getByRole('button', { name: 'Aceptar la pausa' })).toBeEnabled();
        const regresar = await sinRed(page);
        await hoja(page).getByRole('button', { name: 'Aceptar la pausa' }).click();
        await expect(hoja(page).getByRole('alert')).toBeVisible();
        await expect(hoja(page).getByRole('button', { name: 'Aceptar la pausa' })).toBeEnabled();
        await expect(equis(page)).toBeVisible();
        await regresar();
        await cerrarConLaX(page);
        await expect(hoja(page)).toHaveCount(0);
      });

      test('si no se pudo leer, la hoja lo dice y «Intentar de nuevo» la trae sin perder el foco', async ({ page }) => {
        await visit(page, '/panel');
        for (const [quien, listo] of [['Natalia', 'Ya se enteró'], ['Mariana', 'Aceptar la pausa']] as const) {
          const regresar = await sinRed(page);
          await boton(page, quien).click();
          await expect(hoja(page).getByRole('alert')).toHaveText(NETWORK_ERROR);
          await expect(hoja(page).getByRole('button', { name: listo })).toHaveCount(0);
          // El error va solo (bloque 9): sin fechas, sin teléfono ni renglones; «Intentar de nuevo» es el botón principal y se sale con la ✕.
          await expect(hoja(page).getByText(/^(Desde|Hasta)$/)).toHaveCount(0);
          await expect(hoja(page).getByText(/^Quiere congelar|^No le llegó/)).toHaveCount(0);
          await expect(hoja(page).getByRole('link')).toHaveCount(0);
          // Sin «Cerrar» abajo: la ✕, también en la pausa (D-69; crítica 1, 2026-12-15).
          await expect(hoja(page).getByRole('button', { name: 'Cerrar' }).filter({ hasText: /\S/ })).toHaveCount(0);
          await expect(equis(page)).toHaveCount(1);
          await regresar();
          await hoja(page).getByRole('button', { name: 'Intentar de nuevo' }).click();
          await expect(hoja(page).getByRole('button', { name: listo })).toBeEnabled();
          await expect(hoja(page).getByRole('alert')).toHaveCount(0);
          await expect(hoja(page).getByRole('group')).toBeFocused();
          await expect(equis(page)).toHaveCount(1); // también en «No se ha enterado» (D-69; crítica 1, 2026-12-15)
          await cerrarConLaX(page);
          await expect(hoja(page)).toHaveCount(0);
        }
      });

      test('si se cierra y no llega respuesta, no dice que no se guardó', async ({ page }) => {
        await visit(page, '/panel');
        for (const [quien, listo] of [['Natalia', 'Ya se enteró'], ['Mariana', 'Aceptar la pausa']] as const) {
          await boton(page, quien).click();
          await expect(hoja(page).getByRole('button', { name: listo })).toBeEnabled();
          // Se detiene y al final se corta: nunca llega, así no gasta nada.
          let cortar = () => {};
          const cortada = new Promise<void>((ok) => (cortar = ok));
          await page.route('**/panel', async (r) => {
            if (r.request().method() !== 'POST') return r.continue();
            await cortada;
            await r.abort();
          });
          await hoja(page).getByRole('button', { name: listo }).click();
          await expect(hoja(page).getByRole('button', { name: listo === 'Ya se enteró' ? listo : 'Aceptando…' })).toHaveAttribute('aria-busy', 'true');
          // Mientras guarda no hay ✕ (D-69; crítica 1, 2026-12-15): se cierra con Esc, en la pausa y en «No se ha enterado».
          await expect(equis(page)).toHaveCount(0);
          await page.keyboard.press('Escape');
          await expect(hoja(page)).toHaveCount(0);
          cortar();
          await expect(page.getByText(`No supimos si se guardó lo de ${quien}. Ábrela otra vez para ver.`)).toBeVisible();
          await expect(page.getByText(/^No se pudo/)).toHaveCount(0);
          await page.unroute('**/panel');
        }
      });

      test('con la sesión vencida va a Entrar, sin culpar al internet ni dejar el nombre de la alumna', async ({ page, context }) => {
        const cookies = await context.cookies();
        // La cookie sigue ahí, pero el servidor ya no conoce esa sesión: venció o la cerraron desde otro lado.
        const vencer = () => context.addCookies(cookies.map((c) => (/session_(token|data)$/.test(c.name) ? { ...c, value: 'vencida' } : c)));
        // Todo lo que se avisó en el camino, aunque la página ya se haya ido.
        await page.addInitScript(() => {
          new MutationObserver(() => {
            for (const x of document.querySelectorAll('[data-sonner-toast], [role="alert"]')) sessionStorage.setItem('avisos', `${sessionStorage.getItem('avisos') ?? ''}${x.textContent} | `);
          }).observe(document, { childList: true, subtree: true, characterData: true });
        });
        const enEntrar = async () => {
          await expect(page).toHaveURL(/\/entrar/);
          await expect(page.getByLabel(/Correo/).first()).toBeVisible();
          expect(await page.evaluate(() => sessionStorage.getItem('avisos') ?? '')).not.toMatch(/Natalia|Mariana|No pudimos conectar/);
        };
        for (const [quien, listo] of [['Natalia', 'Ya se enteró'], ['Mariana', 'Aceptar la pausa']] as const) {
          // Al abrirla.
          await context.addCookies(cookies);
          await visit(page, '/panel');
          await inicioListo(page);
          await vencer();
          await boton(page, quien).click();
          await enEntrar();
          // Al contestar, ya cerrada: lo que no salió se diría en un aviso.
          await context.addCookies(cookies);
          await visit(page, '/panel');
          await boton(page, quien).click();
          await expect(hoja(page).getByRole('button', { name: listo })).toBeEnabled();
          await vencer();
          let soltar = () => {};
          const suelta = new Promise<void>((ok) => (soltar = ok));
          await page.route('**/panel', async (r) => {
            if (r.request().method() === 'POST') await suelta;
            await r.continue();
          });
          await hoja(page).getByRole('button', { name: listo }).click();
          // Mientras guarda no hay ✕ (D-69; crítica 1, 2026-12-15): se cierra con Esc, en la pausa y en «No se ha enterado».
          await page.keyboard.press('Escape');
          await expect(hoja(page)).toHaveCount(0);
          soltar();
          await enEntrar();
          await page.unroute('**/panel');
        }
      });

      test('si ya no aplica, se dice, la tarjeta se va y el foco pasa a la que sigue y al final al título', async ({ page }) => {
        await visit(page, '/panel/muestrario/inicio?estado=hojas');
        await boton(page, 'Natalia').click();
        await expect(page.getByText('Ya no hace falta avisarle.')).toBeVisible();
        await expect(tarjeta(page, 'Natalia')).toHaveCount(0);
        await expect(hoja(page)).toHaveCount(0);
        await expect(boton(page, 'Regina')).toBeFocused();
        await boton(page, 'Mariana').click();
        await expect(page.getByText('Esta pausa ya no espera respuesta.')).toBeVisible();
        await expect(hoja(page)).toHaveCount(0);
        await expect(boton(page, 'Regina')).toBeFocused();
        await boton(page, 'Regina').click();
        await expect(hoja(page)).toHaveCount(0);
        await expect(page.getByRole('heading', { name: 'Te esperan' })).toBeFocused();
      });
    });

    test.describe('«No se puede», con datos armados', () => {
      test.use({ storageState: DUENA });
      const abrir = async (page: Page, caso: string) => {
        await visit(page, '/panel/muestrario/inicio?estado=hojas-armadas');
        await page.getByRole('button', { name: caso, exact: true }).click();
      };
      test('la nota cuenta sus letras, no se manda si se pasa y no se pierde al regresar', async ({ page, isMobile }) => {
        await abrir(page, 'Dos clases regresan');
        await expect(hoja(page).getByText('«Salgo de viaje de trabajo y regreso el 22.»')).toBeVisible();
        await expect(hoja(page).getByText('clases reservadas regresan a su paquete')).toBeVisible();
        await hoja(page).getByRole('button', { name: 'No se puede' }).click();
        const h = page.getByRole('dialog', { name: 'No se puede esta vez' });
        const nota = h.getByRole('textbox', { name: 'Qué le decimos a Mariana' });
        const enviar = h.getByRole('button', { name: 'Enviar la respuesta' });
        const ayuda = h.getByText('Si quieres, dile por qué.');
        const dondeLoLee = h.getByText('Lo lee en su app, en Mis clases.');
        await expect(nota).toBeFocused();
        await expect(equis(page)).toHaveCount(1); // «No se puede esta vez» trae «Regresar» y suma la ✕ (D-69; crítica 1, 2026-12-15).
        await expect(h.getByText('0 de 280')).toBeVisible();
        // En celular un solo renglón de apoyo, bajo el campo; en tableta y computadora, uno bajo el título y otro bajo el campo (bloque 9).
        await expect(ayuda).toBeVisible();
        await expect(dondeLoLee).toHaveCount(isMobile ? 0 : 1);
        const bajoElCampo = async () => {
          const [campo, renglon] = await Promise.all([nota.boundingBox(), h.getByText(isMobile ? 'Si quieres, dile por qué.' : 'Lo lee en su app, en Mis clases.').boundingBox()]);
          return renglon!.y - (campo!.y + campo!.height);
        };
        expect(await bajoElCampo()).toBeGreaterThanOrEqual(0);

        // Desde que se pasa: el error en el lugar del renglón de apoyo, el contador en tierra dentro del campo y el botón apagado.
        /** Del pie del campo al botón: el renglón de abajo, con su aire. */
        const pieDelCampo = async () => {
          const [c, b] = await Promise.all([nota.boundingBox(), enviar.boundingBox()]);
          return b!.y - (c!.y + c!.height);
        };
        const antes = await pieDelCampo();
        await nota.fill('a'.repeat(283));
        const error = h.getByText('Te pasaste por 3 letras. Acórtalo para enviarlo.', { exact: true });
        await expect(error).toBeVisible();
        await expect(h.getByText('283 de 280')).toBeVisible();
        await expect(nota).toHaveAttribute('aria-invalid', 'true');
        await expect(nota).toHaveAttribute('aria-describedby', /\S/);
        await expect(enviar).toBeDisabled();
        await expect(h.getByText('Te pasaste de las 280 letras. Acórtalo para enviarlo.', { exact: true })).toBeAttached();
        await expect(dondeLoLee).toHaveCount(0);
        await expect(ayuda).toHaveCount(isMobile ? 0 : 1); // en tableta y computadora sigue bajo el título
        const [cuenta, campo] = await Promise.all([h.getByText('283 de 280').boundingBox(), nota.boundingBox()]);
        expect(cuenta!.y + cuenta!.height).toBeLessThanOrEqual(campo!.y + campo!.height);
        expect((await error.boundingBox())!.y).toBeGreaterThan(campo!.y + campo!.height);
        expect(Math.abs((await pieDelCampo()) - antes)).toBeLessThanOrEqual(1); // el error ocupa el lugar del renglón: no brinca
        await nota.fill('a'.repeat(281));
        await expect(h.getByText('Te pasaste por 1 letra. Acórtalo para enviarlo.', { exact: true })).toBeVisible();
        // El error se mece al aparecer, como los demás (`.mece`).
        await expect(h.getByText('Te pasaste por 1 letra. Acórtalo para enviarlo.', { exact: true }).locator('..')).toHaveClass(/(^| )mece( |$)/);
        // Aunque se mande la forma sin el botón (que está apagado), no se envía: ni sale a la red, ni el botón se pone a guardar
        // (en el muestrario contestar no llama al servidor: tarda 250 ms y dice «Listo»), ni sale «Listo» al dar tiempo a contestar.
        let posts = 0;
        const contar = (r: Pedido) => void (r.method() === 'POST' && r.headers()['next-action'] && posts++);
        page.on('request', contar);
        await nota.evaluate((el) => {
          const w = window as unknown as { seGuardo: boolean };
          w.seGuardo = false;
          const dialogo = el.closest('[role="dialog"]')!;
          new MutationObserver(() => void (dialogo.querySelector('[aria-busy="true"]') && (w.seGuardo = true))).observe(dialogo, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-busy'] });
          (el as HTMLTextAreaElement).form!.requestSubmit();
        });
        // Cuatro veces lo que tarda en contestar el muestrario, y la red quieta.
        await page.waitForTimeout(1000);
        await page.waitForLoadState('networkidle');
        page.off('request', contar);
        expect(posts, 'la forma pasada no sale al servidor').toBe(0);
        expect(await page.evaluate(() => (window as unknown as { seGuardo: boolean }).seGuardo), 'el botón no se puso a guardar').toBe(false);
        await expect(h).toBeVisible();
        await expect(h.getByText('Te pasaste por 1 letra. Acórtalo para enviarlo.', { exact: true })).toBeVisible();
        await expect(page.getByText(/^Listo\./)).toHaveCount(0);

        await nota.fill('Ese paquete ya tuvo su pausa.');
        await expect(h.getByText(/^Te pasaste/)).toHaveCount(0);
        await expect(h.getByText('29 de 280')).toBeVisible();
        await expect(enviar).toBeEnabled();
        await expect(isMobile ? ayuda : dondeLoLee).toBeVisible();
        await revisarAccesibilidad(page);
        await h.getByRole('button', { name: 'Regresar' }).click();
        await expect(page.getByRole('dialog', { name: 'Mariana pide una pausa' }).getByRole('group')).toBeFocused();
        await hoja(page).getByRole('button', { name: 'No se puede' }).click();
        await expect(nota).toHaveValue('Ese paquete ya tuvo su pausa.');
        await enviar.click();
        await expect(page.getByText('Listo. Le avisamos a Mariana que esta vez no se pudo.')).toBeVisible();
        await expect(hoja(page)).toHaveCount(0);
      });
      test('a 768: «Si quieres…» bajo el título y «Lo lee…» bajo el campo; «No tenemos su celular.» junto a «No le llegó…»', async ({ page }) => {
        await page.setViewportSize({ width: 768, height: 1024 });
        await abrir(page, 'Dos clases regresan');
        await hoja(page).getByRole('button', { name: 'No se puede' }).click();
        const h = page.getByRole('dialog', { name: 'No se puede esta vez' });
        const nota = h.getByRole('textbox', { name: 'Qué le decimos a Mariana' });
        await expect(nota).toBeFocused();
        const [titulo, ayuda, campo, dondeLoLee] = await Promise.all([
          h.getByRole('heading', { name: 'No se puede esta vez' }).boundingBox(),
          h.getByText('Si quieres, dile por qué.').boundingBox(),
          nota.boundingBox(),
          h.getByText('Lo lee en su app, en Mis clases.').boundingBox(),
        ]);
        expect(ayuda!.y).toBeGreaterThanOrEqual(titulo!.y + titulo!.height - 1);
        expect(ayuda!.y + ayuda!.height).toBeLessThanOrEqual(campo!.y);
        expect(dondeLoLee!.y).toBeGreaterThanOrEqual(campo!.y + campo!.height);

        await abrir(page, 'Sin celular');
        const sinCel = hoja(page).getByText('No tenemos su celular.', { exact: true });
        const aviso = hoja(page).getByText('No le llegó el aviso por correo ni a su app.');
        await expect(sinCel).toBeVisible();
        await expect(aviso).toBeVisible();
        const [a, b] = await Promise.all([sinCel.locator('..').boundingBox(), aviso.locator('..').boundingBox()]);
        expect(Math.round(b!.y - (a!.y + a!.height))).toBe(8);
      });
      test('en tableta, ventana de 500 al centro con relleno de 32: la pausa, «No se puede», «No se ha enterado» y celebrar', async ({ page, isMobile }) => {
        test.skip(!isMobile, 'La tableta, en el teléfono');
        await page.setViewportSize({ width: 768, height: 1024 });
        // ELECCIONES-P10 (2026-12-11): la medida de computadora, 500 con relleno 32 (el bloque 9 la dibujó a 520 con 36).
        const mide = async (cual: string) => {
          const h = hoja(page);
          await expect(h).toBeVisible();
          await expect.poll(async () => (await h.boundingBox())!.width, cual).toBe(500);
          const m = await h.evaluate((d) => {
            const r = d.getBoundingClientRect(), icono = d.querySelector('[data-icono]')!.getBoundingClientRect();
            const cuerpo = getComputedStyle(d.querySelector('[data-desplaza]')!);
            return { izq: r.left, der: innerWidth - r.right, arriba: icono.top - r.top, ci: cuerpo.paddingLeft, cd: cuerpo.paddingRight };
          });
          expect(Math.round(m.izq), `${cual}: al centro`).toBe(Math.round(m.der));
          expect(Math.round(m.arriba), `${cual}: 32 arriba`).toBe(32);
          expect([m.ci, m.cd], `${cual}: 32 a los lados`).toEqual(['32px', '32px']);
        };
        await abrir(page, 'Dos clases regresan');
        await mide('la pausa');
        await hoja(page).getByRole('button', { name: 'No se puede' }).click();
        await expect(page.getByRole('dialog', { name: 'No se puede esta vez' })).toBeVisible();
        await mide('«No se puede esta vez»');
        await page.keyboard.press('Escape');
        await expect(hoja(page)).toHaveCount(0);
        await page.getByRole('button', { name: 'Se canceló la clase', exact: true }).click();
        await mide('«No se ha enterado»');
        await page.keyboard.press('Escape');
        await visit(page, '/panel/muestrario/inicio?estado=celebrar');
        await page.getByRole('region', { name: /^Para celebrar hoy/ }).getByRole('button', { name: /^Regina/ }).click();
        await mide('celebrar');
      });
      test('en celular con «Más grande», el ícono de arriba se va solo si la hoja no cabe', async ({ page, isMobile }) => {
        test.skip(!isMobile, 'Solo en celular');
        await page.setViewportSize({ width: 390, height: 844 });
        // El dibujo (hojas-2026-12-11, arma-hojas.cjs:67-68) quita `.b1-em` solo si la hoja no cabe en su 85 %.
        const icono = () => hoja(page).locator('[data-icono]');
        const cierra = async () => {
          await page.keyboard.press('Escape');
          await expect(hoja(page)).toHaveCount(0);
        };
        await abrir(page, 'Dos clases regresan');
        await expect(hoja(page).getByRole('button', { name: 'Aceptar la pausa' })).toBeVisible();
        await expect(icono(), 'con la letra normal cabe y lo lleva').toBeVisible();
        await cierra();
        // Cada visita trae la letra normal: se pone «Más grande» con la hoja abierta (también prueba que lo vuelve a medir).
        const grande = () => page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
        await abrir(page, 'Dos clases regresan');
        await expect(hoja(page).getByRole('button', { name: 'Aceptar la pausa' })).toBeEnabled();
        await grande();
        await expect(icono(), 'la pausa como abre no cabe').toBeHidden();
        // Con la hoja abierta, de vuelta a la letra normal: ya cabe y el ícono regresa.
        await page.evaluate(() => void (document.documentElement.dataset.letra = 'normal'));
        await expect(icono(), 'con la letra normal regresa').toBeVisible();
        await cierra();
        await abrir(page, 'Ya no se puede');
        await expect(hoja(page).getByText('Ese paquete ya usó su pausa.')).toBeVisible();
        await grande();
        await expect(icono(), '«Ya no se puede» cabe y lo lleva').toBeVisible();
        await cierra();
        await page.getByRole('button', { name: 'Se canceló la clase', exact: true }).click();
        const renglon = hoja(page).getByText(/^No le llegó el aviso/);
        await expect(renglon).toBeVisible();
        // Sin su «Cerrar» de abajo (D-69; crítica 1, 2026-12-15: la ✕ arriba) ya cabe con «Más grande» y lleva el ícono:
        // de verdad cabe (nada queda por desplazar) y el renglón, entero arriba de los botones.
        await expect(hoja(page).getByRole('button', { name: 'Cerrar' })).toHaveCount(1);
        await expect(icono(), '«No se ha enterado» cabe y lo lleva').toBeVisible();
        await expect
          .poll(() => hoja(page).locator('[data-desplaza]').first().evaluate((z) => z.scrollHeight - z.clientHeight), 'no queda nada por desplazar')
          .toBeLessThanOrEqual(1);
        // Los botones se vuelven a acomodar un cuadro después: se espera a la medida final.
        await expect
          .poll(async () => {
            const r = (await renglon.boundingBox())!;
            const b = (await hoja(page).locator('[data-botones]').boundingBox())!;
            return b.y - (r.y + r.height);
          })
          .toBeGreaterThanOrEqual(0);
      });
      test('si ya no se puede aceptar, dice por qué y no lo ofrece', async ({ page, isMobile }) => {
        await abrir(page, 'Ya no se puede');
        await expect(hoja(page).getByText('Ese paquete ya usó su pausa.')).toBeVisible();
        await expect(hoja(page).getByRole('button', { name: 'Aceptar la pausa' })).toHaveCount(0);
        await expect(hoja(page).getByRole('button', { name: 'No se puede' })).toBeEnabled();
        // Sin «Cerrar» abajo: la ✕ (D-69; crítica 1, 2026-12-15).
        await expect(hoja(page).getByRole('button', { name: 'Cerrar' })).toHaveCount(1);
        await expect(equis(page)).toHaveCount(1);
        // En celular, un solo renglón de apoyo: el de abajo; el del paquete, solo en tableta y computadora.
        await expect(hoja(page).getByText('Quiere congelar su paquete de 16 clases.')).toHaveCount(isMobile ? 0 : 1);
      });
      test('ya empezó: desde cuándo cuenta; en celular, sin el renglón del paquete', async ({ page, isMobile }) => {
        await abrir(page, 'Ya empezó');
        await expect(hoja(page).getByText('La pidió desde el 7 de diciembre: cuenta desde hoy.')).toBeVisible();
        await expect(hoja(page).getByText('Por enfermedad', { exact: true })).toBeVisible();
        await expect(hoja(page).getByText('Quiere congelar su paquete Ilimitado.')).toHaveCount(isMobile ? 0 : 1);
      });
      test('el motivo siempre sale en la hoja, con cuándo la pidió', async ({ page }) => {
        for (const motivo of ['Por enfermedad', 'Por otro motivo']) {
          await abrir(page, motivo);
          await expect(hoja(page).getByText(motivo, { exact: true })).toBeVisible();
          await expect(hoja(page).getByText(/^La pidió ayer a las\s9:40\sPM$/)).toBeVisible();
          await expect(hoja(page).getByText('Quiere congelar su paquete de 16 clases.')).toBeVisible();
        }
      });
      test('la nota larga de ella: a 15 px; en celular, cortada a tres renglones con «Ver toda»', async ({ page, isMobile }) => {
        await abrir(page, 'Todo muy largo');
        const cita = hoja(page).getByText(/^«Me voy a cuidar a mi mamá/);
        await expect(cita).toHaveCSS('font-size', '15px');
        const verToda = hoja(page).getByRole('button', { name: 'Ver toda' });
        if (!isMobile) {
          await expect(verToda).toHaveCount(0);
          expect(await cita.evaluate((el) => getComputedStyle(el).webkitLineClamp)).toBe('none'); // entera
          return;
        }
        await expect(verToda).toHaveAttribute('aria-expanded', 'false');
        const corta = (await cita.boundingBox())!.height;
        expect(corta).toBeLessThanOrEqual(3 * 20.25 + 1);
        // La liga mide 44 para el dedo sin abrir su renglón.
        const liga = (await verToda.boundingBox())!;
        expect(liga.height).toBeGreaterThanOrEqual(44);
        await expect(verToda).toHaveCSS('font-size', '14px');
        await expect(verToda).toHaveCSS('text-decoration-line', 'none');
        // Cuenta los efectos que se le piden a la nota (no depende de alcanzar a verlos correr) y espera a que acaben.
        await cita.evaluate((el) => {
          const pedir = el.animate.bind(el);
          (el as HTMLElement & { efectos: number }).efectos = 0;
          el.animate = (...a) => ((el as HTMLElement & { efectos: number }).efectos++, pedir(...a));
        });
        const efectos = () =>
          cita.evaluate(async (el) => {
            await Promise.all(el.getAnimations().map((a) => a.finished));
            const n = (el as HTMLElement & { efectos: number }).efectos;
            (el as HTMLElement & { efectos: number }).efectos = 0;
            return n;
          });
        await verToda.click();
        const verMenos = hoja(page).getByRole('button', { name: 'Ver menos' });
        expect(await efectos()).toBe(1); // se abre deslizando
        await expect(verMenos).toHaveAttribute('aria-expanded', 'true');
        await expect(verMenos).toBeFocused();
        expect((await cita.boundingBox())!.height).toBeGreaterThan(corta);
        await verMenos.click();
        expect(await efectos()).toBe(1); // y se cierra igual
        await expect(verToda).toBeVisible();
        await expect(verToda).toBeFocused();
        expect((await cita.boundingBox())!.height).toBeCloseTo(corta, 0);

        // Si se ensancha a tableta con la nota abierta, va entera y sin «Ver menos».
        await verToda.click();
        expect(await efectos()).toBe(1);
        await expect(verMenos).toBeVisible();
        const ancho = page.viewportSize()!;
        await page.setViewportSize({ width: 768, height: ancho.height });
        await expect(hoja(page).getByRole('button', { name: /^Ver (toda|menos)$/ })).toHaveCount(0);
        expect(await cita.evaluate((el) => getComputedStyle(el).webkitLineClamp)).toBe('none');
        await page.setViewportSize(ancho);
        await expect(verMenos).toBeVisible();

        // Con «reducir movimiento», sin efecto.
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await verMenos.click();
        expect(await efectos()).toBe(0);
        await expect(verToda).toBeVisible();
        await verToda.click();
        expect(await efectos()).toBe(0);
        await expect(verMenos).toBeVisible();
      });
      // Decisión del usuario en el J3: «Ver toda» abre y cierra con la altura animada, sin parpadeo al cerrar (el cuadro con la
      // nota entera que asomaba al final). El alto de la nota, cuadro por cuadro, nunca vuelve a subir mientras se cierra.
      test('pausa: Ver toda y Ver menos sin parpadeo', async ({ page, isMobile }) => {
        test.skip(!isMobile, 'Solo teléfono: en tableta y computadora la nota va entera');
        await abrir(page, 'Todo muy largo');
        const cita = hoja(page).locator('span.font-heading').filter({ hasText: /^«Me voy a cuidar a mi mamá/ });
        await expect(cita).toHaveCount(1);
        await hoja(page).getByRole('button', { name: 'Ver toda' }).click();
        const verMenos = hoja(page).getByRole('button', { name: 'Ver menos' });
        await expect(verMenos).toBeVisible();
        await cita.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
        const altos = await cita.evaluate(async (nota) => {
          const boton = [...document.querySelectorAll<HTMLElement>('[role="dialog"] button')].find((b) => b.textContent === 'Ver menos')!;
          const r = [nota.getBoundingClientRect().height];
          boton.click();
          const fin = performance.now() + 700;
          while (performance.now() < fin) {
            await new Promise((ok) => requestAnimationFrame(ok));
            r.push(nota.getBoundingClientRect().height);
          }
          return r;
        });
        expect(altos.at(-1)!, `${altos}`).toBeLessThan(altos[0]); // sí se cerró
        for (let i = 1; i < altos.length; i++) expect(altos[i], `cuadro ${i}: ${altos.map(Math.round)}`).toBeLessThanOrEqual(altos[i - 1] + 1);
        await expect(hoja(page).getByRole('button', { name: 'Ver toda' })).toBeVisible();
      });
      test('sin celular, lo dice donde iría el teléfono y no hay a dónde llamar', async ({ page, isMobile }) => {
        await abrir(page, 'Sin celular');
        await expect(hoja(page).getByText('No tenemos su celular.', { exact: true })).toBeVisible();
        await expect(hoja(page).getByRole('link')).toHaveCount(0);
        await expect(hoja(page).getByRole('button', { name: 'Ya se enteró' })).toBeEnabled();
        // En celular, un solo renglón; en tableta y computadora, los dos juntos, a 8.
        const aviso = hoja(page).getByText('No le llegó el aviso por correo ni a su app.');
        await expect(aviso).toHaveCount(isMobile ? 0 : 1);
        if (!isMobile) {
          const [a, b] = await Promise.all([hoja(page).getByText('No tenemos su celular.', { exact: true }).locator('..').boundingBox(), aviso.locator('..').boundingBox()]);
          expect(Math.round(b!.y - (a!.y + a!.height))).toBe(8);
        }
      });
      test('cambió su lugar: en un renglón, con quién tras el «·»', async ({ page }) => {
        await abrir(page, 'Cambió su lugar');
        await expect(hoja(page).getByText(/^Cambió su lugar\s·\scon\sMary\sTere$/)).toBeVisible();
      });
      test('se canceló la clase o su reserva: el renglón bajo la hora tachada, a 15 y en carbón, como los demás casos', async ({ page }, info) => {
        // libre-d.css:202 (`.d-kh-s` a 15) y p1-linea.css:33 (en carbón dentro del boleto); su ícono, también en carbón.
        for (const width of info.project.name === 'telefono' ? [390] : [1280]) {
          await page.setViewportSize({ width, height: 844 });
          for (const [caso, texto] of [['Se canceló la clase', /^Se canceló\s·\scon\sMary\sTere$/], ['Se canceló su reserva', /^Se\scanceló\ssu\sreserva$/]] as const) {
            await abrir(page, caso);
            const h = hoja(page);
            await expect(h.getByRole('heading', { level: 3 })).toHaveCSS('text-decoration-line', 'line-through');
            const renglon = h.locator('[data-boleto] h3 + p');
            await expect(renglon).toHaveText(texto);
            await expect(renglon).toHaveCSS('font-size', '15px');
            await expect(renglon).toHaveCSS('color', 'rgb(44, 44, 44)');
            await expect(renglon.locator('svg')).toHaveCSS('color', 'rgb(44, 44, 44)');
          }
        }
      });
      // DESIGN_RULES §6: se quita antes que salirse. A 320 con la letra «Más grande», « · con Mary Tere» no cabe y se quita
      // (`useCabe`, hoja-no-se-entero.tsx); el lector sigue oyendo con quién, junto a la hora. Donde cabe, sigue ahí.
      test('se canceló la clase: « · con Mary Tere» se quita si no cabe, en vez de salirse del boleto', async ({ page }, info) => {
        const renglon = () => hoja(page).locator('[data-boleto] h3 + p');
        /** El texto del renglón, con los espacios duros como espacios, y cuánto se sale su letra por la derecha. */
        const leer = () =>
          renglon().evaluate((p) => {
            let borde = -Infinity;
            const ver = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
            while (ver.nextNode()) {
              const rango = document.createRange();
              rango.selectNodeContents(ver.currentNode);
              for (const r of rango.getClientRects()) if (r.width > 0) borde = Math.max(borde, r.right);
            }
            return { texto: p.textContent!.replaceAll('\u00a0', ' '), sobra: borde - p.getBoundingClientRect().right };
          });
        const letra = (l: 'normal' | 'mas-grande') => page.evaluate((x) => void (document.documentElement.dataset.letra = x), l);
        const abrirCon = async (width: number, l: 'normal' | 'mas-grande') => {
          await page.setViewportSize({ width, height: 844 });
          await visit(page, '/panel/muestrario/inicio?estado=hojas-armadas');
          await letra(l);
          await page.getByRole('button', { name: 'Se canceló la clase', exact: true }).click();
          await expect(renglon()).toBeVisible();
          await quieta(page);
        };
        const sinSalirse = async (donde: string) => {
          const { sobra } = await leer();
          expect(Number.isFinite(sobra), `${donde}: el renglón no tiene letra que medir`).toBe(true);
          expect(sobra, `${donde}: la letra se sale ${sobra} px del renglón`).toBeLessThanOrEqual(0.5);
        };

        if (info.project.name === 'telefono') {
          // 320 con «Más grande», puesta antes de abrir: solo «Se canceló».
          await abrirCon(320, 'mas-grande');
          await expect.poll(async () => (await leer()).texto).toBe('Se canceló');
          // El lector sigue oyendo con quién, junto a la hora. Su texto, exacto; su nombre, con el espacio que Chromium pone antes
          // de la coma (el `sr-only` del boleto común va fuera del renglón y cuenta como bloque): «7:00 PM , con Mary Tere».
          const hora = hoja(page).getByRole('heading', { level: 3 });
          await expect(hora).toHaveText('7:00 PM, con Mary Tere');
          await expect(hora).toHaveAccessibleName(/^7:00 PM ?, con Mary Tere$/);
          await sinSalirse('320, más grande');

          // 390 con letra normal: cabe, en el mismo renglón.
          await abrirCon(390, 'normal');
          await expect.poll(async () => (await leer()).texto).toMatch(/^Se canceló · con Mary Tere$/);
          await sinSalirse('390, normal');

          // 320 con letra normal y la hoja abierta: al poner «Más grande», se quita.
          await abrirCon(320, 'normal');
          await expect.poll(async () => (await leer()).texto).toMatch(/^Se canceló · con Mary Tere$/);
          await sinSalirse('320, normal');
          await letra('mas-grande');
          await expect.poll(async () => (await leer()).texto).toBe('Se canceló');
          await sinSalirse('320, más grande con la hoja abierta');
        } else {
          await abrirCon(1280, 'normal');
          await expect.poll(async () => (await leer()).texto).toMatch(/^Se canceló · con Mary Tere$/);
          await sinSalirse('1280, normal');
        }
      });
    });

    // Gastan el aviso de Ivana y la pausa de Paulina: solo en computadora, y en este orden.
    test.describe('al contestarlas', () => {
      test.beforeEach(({}, info) => void test.skip(info.project.name !== 'computadora', 'Gasta el aviso y la pausa: solo computadora'));

      test.describe('en «Ver como»', () => {
        test.use({ storageState: DUENA });
        test('no guarda nada y dice por qué; la tarjeta se queda', async ({ page }) => {
          await visit(page, '/panel/usuarios');
          await page.getByRole('link', { name: /Recepción Prueba/ }).first().click();
          await page.getByRole('button', { name: 'Ver el panel como Recepción Prueba' }).click();
          await expect(page).toHaveURL(/\/panel$/);
          for (const [quien, listo] of [['Ivana', 'Ya se enteró'], ['Paulina', 'Aceptar la pausa']] as const) {
            await boton(page, quien).click();
            await hoja(page).getByRole('button', { name: listo }).click();
            await expect(hoja(page).getByRole('alert')).toHaveText('Estás usando "Ver como". Vuelve a tu cuenta para hacer cambios.');
            await expect(hoja(page).getByRole('button', { name: listo })).toBeEnabled();
            await cerrarConLaX(page);
            await expect(boton(page, quien)).toBeFocused();
          }
          await page.getByRole('region', { name: 'Ver como' }).getByRole('button', { name: 'Volver a mi panel' }).click();
          await expect(page.getByRole('region', { name: 'Ver como' })).toHaveCount(0);
        });
      });

      test.describe('Recepción', () => {
        test.use({ storageState: RECEPCION });
        test('«Ya se enteró»: sin red no dice que se guardó; si llega tarde, no le quita el foco a otra hoja', async ({ page }) => {
          await visit(page, '/panel');
          await boton(page, 'Ivana').click();
          const listo = hoja(page).getByRole('button', { name: 'Ya se enteró' });
          await expect(listo).toBeEnabled();
          const regresar = await sinRed(page);
          await listo.click();
          await expect(hoja(page).getByRole('alert')).toHaveText('No se guardó. Revisa tu internet e intenta de nuevo.');
          await expect(hoja(page).getByText('No le llegó el aviso por correo ni a su app.')).toHaveCount(0);
          await regresar();

          let soltar = () => {};
          const suelta = new Promise<void>((ok) => (soltar = ok));
          let mandadas = 0;
          await page.route('**/panel', async (r) => {
            if (r.request().method() === 'POST' && mandadas++ === 0) await suelta;
            await r.continue();
          });
          await listo.dblclick();
          await expect(listo).toHaveAttribute('aria-busy', 'true');
          expect(mandadas).toBe(1);
          await page.keyboard.press('Escape'); // mientras guarda no hay ✕ (D-69; crítica 1, 2026-12-15)
          await expect(hoja(page)).toHaveCount(0);
          await boton(page, 'Mariana').click();
          const otra = page.getByRole('dialog', { name: 'Mariana pide una pausa' });
          await expect(otra).toBeVisible();
          soltar();
          await expect(page.getByText('Listo.', { exact: true })).toHaveCount(1);
          await expect(tarjetaDe(page, 'Ivana')).toHaveCount(0);
          await expect(otra.getByRole('button', { name: 'Aceptar la pausa' })).toBeEnabled();
          expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
          await cerrarConLaX(page);
          await expect(boton(page, 'Mariana')).toBeFocused();
          await page.reload();
          await inicioListo(page);
          await expect(tarjeta(page, 'Natalia')).toBeVisible();
          await expect(tarjeta(page, 'Ivana')).toHaveCount(0);
        });

        test('una pausa que otra persona contesta mientras tanto: se dice y la tarjeta se va; la aceptada ya no sale', async ({ page, context }) => {
          await visit(page, '/panel');
          const otra = await context.newPage();
          await visit(otra, '/panel');
          await boton(otra, 'Paulina').click();
          await expect(hoja(otra).getByRole('button', { name: 'Aceptar la pausa' })).toBeEnabled();

          await boton(page, 'Paulina').click();
          await expect(hoja(page).getByText('«Salgo de viaje de trabajo.»')).toBeVisible();
          // La que sigue en la lista o, si es la última, la de antes.
          const orden = await page.locator('[data-tarjeta]').evaluateAll((xs) => xs.map((x) => x.getAttribute('data-tarjeta')));
          const i = orden.indexOf(await tarjetaDe(page, 'Paulina').getAttribute('data-tarjeta'));
          const sigue = orden[i + 1] ?? orden[i - 1];
          await hoja(page).getByRole('button', { name: 'Aceptar la pausa' }).dblclick();
          await expect(page.getByText(/^Listo\. El paquete de Paulina queda en pausa del .+\.$/)).toHaveCount(1);
          await expect(hoja(page)).toHaveCount(0);
          await expect(tarjeta(page, 'Paulina')).toHaveCount(0);
          await expect(page.locator(`[data-tarjeta="${sigue}"]`).getByRole('button')).toBeFocused();

          await hoja(otra).getByRole('button', { name: 'Aceptar la pausa' }).click();
          await expect(otra.getByText('Esta pausa ya no espera respuesta.')).toBeVisible();
          await expect(hoja(otra)).toHaveCount(0);
          await expect(tarjeta(otra, 'Paulina')).toHaveCount(0);
          await page.reload();
          await inicioListo(page);
          await expect(tarjeta(page, 'Mariana')).toBeVisible();
          await expect(tarjeta(page, 'Paulina')).toHaveCount(0);
        });
      });
    });
  });

  test.describe('Una alumna, para celebrar', () => {
    const tocar = (page: Page, nombre: RegExp) => page.getByRole('region', { name: /^Para celebrar hoy/ }).getByRole('button', { name: nombre });
    const hayClases = PARTES.some((p) => p.parte === 'clases' && p.existe);

    test.describe('Gerencia', () => {
      test.use({ storageState: DUENA });
      test('si cumple y no viene: su teléfono, para felicitarla; al cerrar, el foco regresa a ella', async ({ page }) => {
        await visit(page, '/panel');
        await tocar(page, /^Gabriela/).click();
        const hoja = page.getByRole('dialog', { name: 'Cumpleaños de Gabriela' });
        await expect(hoja.getByText('Gabriela Prueba')).toBeVisible();
        await expect(hoja.getByText('Hoy no tiene clase: felicítala por mensaje.')).toBeVisible();
        await expect(hoja.getByRole('link', { name: 'Llamarle a Gabriela' })).toHaveAttribute('href', /^tel:\+52\d{10}$/);
        await expect(hoja.getByRole('link', { name: 'Escribirle a Gabriela por WhatsApp' })).toHaveAttribute('href', /^https:\/\/wa\.me\/52\d{10}$/);
        await revisarAccesibilidad(page);
        // La ✕, sin «Cerrar» abajo (D-69; crítica 1, 2026-12-15).
        await expect(hoja.getByRole('button', { name: 'Cerrar' })).toHaveCount(1);
        await hoja.getByRole('button', { name: 'Cerrar' }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(tocar(page, /^Gabriela/)).toBeFocused();
      });
      test('sube desde abajo (o aparece suave) también la primera vez que se abre', async ({ page }) => {
        await visit(page, '/panel/muestrario/inicio?estado=celebrar');
        await page.evaluate(() => document.addEventListener('transitionrun', (e) => void ((e.target as Element).matches('[role="dialog"]') && (document.documentElement.dataset.entro = 'si'))));
        await tocar(page, /^Regina/).click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('data-entro', 'si');
      });
      test('qué hacer cuando llegue: uno o dos renglones (en celular, uno), y ninguno si su clase ya terminó', async ({ page }, info) => {
        // En el muestrario: la clase de la semilla puede terminar a media corrida.
        await visit(page, '/panel/muestrario/inicio?estado=celebrar-muchas');
        // En celular la hoja lleva un renglón de apoyo como máximo: si cumple y además es su primera clase o una meta, solo el segundo.
        const celular = info.project.name === 'telefono';
        for (const [quien, frases, terminada] of [
          [/^Regina Canul/, ['Recíbela y enséñale el reformer.'], false],
          [/^María/, [...(celular ? [] : ['Felicítala cuando llegue.']), 'También es su primera clase: enséñale el reformer.'], false],
          [/^Sol/, [...(celular ? [] : ['Felicítala cuando llegue.']), 'También es su clase 100, una meta de Tu camino.'], false],
          [/^Paz/, [], true],
        ] as const) {
          await tocar(page, quien).click();
          const hoja = page.getByRole('dialog');
          await expect(hoja.getByRole('link', { name: 'Abrir su clase' })).toBeVisible();
          for (const frase of frases) await expect(hoja.getByText(frase)).toBeVisible();
          await expect(hoja.getByText(/^(Recíbela|Felicítala|También|Es una meta)/).filter({ visible: true })).toHaveCount(frases.length);
          // Su clase ya terminó: el boleto lo dice, en un renglón con la coach.
          await expect(hoja.getByText('· ya terminó')).toHaveCount(terminada ? 1 : 0);
          if (terminada) {
            // Con la hoja ya quieta y los dos en el mismo cuadro: mientras sube, dos medidas por separado caen en cuadros distintos
            // y la hoja se movió entre una y otra (unos 30 px en 60 ms).
            await quieta(page);
            const [coach, termino] = await hoja.evaluate((d) => {
              const arriba = (texto: string) => {
                const r = document.createRange();
                r.selectNodeContents([...d.querySelectorAll('span')].find((s) => s.textContent === texto)!);
                // Sus pedazos (React deja «con » y «José» aparte): un renglón es una sola altura.
                return [...new Set([...r.getClientRects()].filter((q) => q.width > 1).map((q) => Math.round(q.top * 10) / 10))];
              };
              return [arriba('con José'), arriba('· ya terminó')];
            });
            // Un solo renglón cada uno, y el mismo.
            expect(coach).toHaveLength(1);
            expect(termino).toHaveLength(1);
            expect(Math.abs(coach[0] - termino[0])).toBeLessThan(2);
          }
          await page.keyboard.press('Escape');
          await expect(page.getByRole('dialog')).toHaveCount(0);
        }
      });
      test('si no viene y no tenemos su celular: en celular un renglón; en tableta y computadora, dos', async ({ page }, info) => {
        await visit(page, '/panel/muestrario/inicio?estado=celebrar-muchas');
        await tocar(page, /^Itzel/).click();
        const hoja = page.getByRole('dialog', { name: 'Cumpleaños de Itzel' });
        const visibles = hoja.getByText(/^(Hoy no tiene clase|No tenemos su celular)/).filter({ visible: true });
        if (info.project.name === 'telefono') await expect(visibles).toHaveText(['Hoy no tiene clase y no tenemos su celular.']);
        else await expect(visibles).toHaveText(['No tenemos su celular.', 'Hoy no tiene clase.']);
        await expect(hoja.getByRole('link', { name: /^(Llamarle|Escribirle)/ })).toHaveCount(0);
        await expect(hoja.getByRole('link', { name: 'Abrir su ficha' })).toBeVisible();
        if (info.project.name === 'telefono') {
          // A 768 ya es tableta: los dos.
          await page.setViewportSize({ width: 768, height: 1024 });
          await expect(visibles).toHaveText(['No tenemos su celular.', 'Hoy no tiene clase.']);
        }
      });
      test('si viene: el boleto de su clase', async ({ page }) => {
        const { claseDeHoy: c } = datosDelInicio();
        await visit(page, '/panel');
        for (const [quien, titulo] of [
          [/^Regina/, 'Primera clase de Regina'],
          [/^Marisol/, 'Clase 10 de Marisol'],
          [/^Valentina/, 'Cumpleaños de Valentina'],
        ] as const) {
          await tocar(page, quien).click();
          const hoja = page.getByRole('dialog', { name: titulo });
          await expect(hoja.getByText('Hoy', { exact: true })).toBeVisible();
          await expect(hoja.getByRole('heading', { level: 3 })).toHaveText(`${timeLabel(c.hora)}, con Valeria`);
          await expect(hoja.getByRole('link', { name: /^Llamarle/ })).toHaveCount(0);
          const abrir = hoja.getByRole('link', { name: 'Abrir su clase' });
          if (hayClases) await expect(abrir).toHaveAttribute('href', `/panel/clases?dia=${c.dia}&clase=${c.id}`);
          else await expect(abrir).toHaveCount(0);
          await page.keyboard.press('Escape');
          await expect(page.getByRole('dialog')).toHaveCount(0);
          await expect(tocar(page, quien)).toBeFocused();
        }
      });
      test('con sus pantallas, «Abrir su clase» y «Abrir su ficha»', async ({ page }) => {
        await visit(page, '/panel/muestrario/inicio?estado=celebrar');
        await tocar(page, /^Regina/).click();
        await expect(page.getByRole('dialog').getByRole('link', { name: 'Abrir su clase' })).toHaveAttribute('href', /^\/panel\/clases\?dia=[\d-]+&clase=/);
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await tocar(page, /^Gabriela/).click();
        await expect(page.getByRole('dialog').getByRole('link', { name: 'Abrir su ficha' })).toBeVisible();
        await revisarAccesibilidad(page);
      });
    });

    test.describe('Coach', () => {
      test.use({ storageState: COACH_INICIO });
      test('dice «Tu clase», sin teléfono', async ({ page }) => {
        await visit(page, '/panel');
        await tocar(page, /^Valentina/).click();
        const hoja = page.getByRole('dialog', { name: 'Cumpleaños de Valentina' });
        await expect(hoja.getByText('Tu clase', { exact: true })).toBeVisible();
        await expect(hoja.getByRole('link', { name: /^(Llamarle|Escribirle)/ })).toHaveCount(0);
      });
    });
  });
});

test.describe('El orden de las piezas', () => {
  type Ancho = { width: number; letra?: 'mas-grande' };

  /** Las piezas con algo que enfocar, en el orden del DOM, con lo alto de su sección. */
  const piezasEnOrden = (page: Page) =>
    page.evaluate(() => {
      const vistas: { id: string; top: number }[] = [];
      for (const el of document.querySelectorAll<HTMLElement>('main section[aria-labelledby^="ini-"] :is(a[href], button, [tabindex="0"])')) {
        const seccion = el.closest('section')!;
        const id = seccion.getAttribute('aria-labelledby')!.slice(4);
        if (el.getClientRects().length && vistas.at(-1)?.id !== id) vistas.push({ id, top: seccion.getBoundingClientRect().top });
      }
      return vistas;
    });

  // «Hacer algo» arriba de «Te esperan» en celular y tableta (ELECCIONES-P9, vuelta 5).
  for (const [quien, sesion, orden] of [
    ['Gerencia', DUENA, ['hacer-algo', 'te-esperan', 'celebrar', 'clases', 'seguimiento']],
    ['Recepción', RECEPCION, ['hacer-algo', 'te-esperan', 'celebrar', 'clases', 'seguimiento']],
    ['Coach', COACH_INICIO, ['hacer-algo', 'te-esperan', 'celebrar', 'clases', 'semana']],
  ] as const) {
    test.describe(quien, () => {
      test.use({ storageState: sesion });
      test('el tabulador las recorre de arriba abajo, como se ven en celular y en tableta', async ({ page, isMobile }) => {
        test.skip(!isMobile, 'Solo teléfono');
        await page.setViewportSize({ width: 390, height: 844 });
        await visit(page, '/panel');
        await inicioListo(page);
        // Todas leídas: si una llega a media vuelta, el foco se la salta.
        for (const id of orden) await expect(page.locator(`#ini-${id}`)).toBeVisible();
        await expect(page.locator('main [aria-hidden].rounded-card')).toHaveCount(0);

        // Lo que se puede enfocar, en el orden del DOM, va de arriba abajo, en el celular y en la tableta.
        let enElDom: string[] = [];
        for (const width of [390, 600, 768, 1023]) {
          await page.setViewportSize({ width, height: 900 });
          const piezas = await piezasEnOrden(page);
          expect(piezas, `${width}`).toEqual(piezas.toSorted((a, b) => a.top - b.top));
          const ids = piezas.map((p) => p.id);
          expect(ids.slice(0, 2), `${width}`).toEqual(['hacer-algo', 'te-esperan']);
          expect(new Set(ids).size, `${width}`).toBe(ids.length);
          if (width === 390) enElDom = ids;
        }

        // Y lo mismo con la tecla, de verdad, en el celular.
        await page.setViewportSize({ width: 390, height: 844 });
        await page.locator('#ini-hacer-algo').focus();
        const conTecla: string[] = [];
        for (let i = 0; i < 80; i++) {
          await page.keyboard.press('Tab');
          const id = await page.evaluate(() => document.activeElement?.closest('main section[aria-labelledby^="ini-"]')?.getAttribute('aria-labelledby')?.slice(4) ?? null);
          if (!id) break;
          if (conTecla.at(-1) !== id) conTecla.push(id);
        }
        expect(conTecla).toEqual(enElDom);
      });
    });
  }

  // La tableta (ELECCIONES-P9, vueltas 4 y 5): los atajos juntos al centro, los títulos al centro y «Te esperan» repartida.
  test.describe('en tableta', () => {
    for (const [quien, sesion] of [
      ['Gerencia', DUENA],
      ['Coach', COACH_INICIO],
    ] as const) {
      test.describe(quien, () => {
        test.use({ storageState: sesion });
        test('los atajos van juntos al centro, 104 cada uno, con su nombre en un renglón', async ({ page, isMobile }) => {
          test.skip(!isMobile, 'Solo teléfono');
          // Todos los círculos de esa persona, también los que esperan su pantalla (en la semilla, solo sale «Mi perfil»).
          await visit(page, '/panel/muestrario/inicio?estado=aldia');
          await quieta(page);
          for (const letra of ['normal', 'mas-grande']) {
            await page.evaluate((l) => void (document.documentElement.dataset.letra = l), letra);
            for (const width of [600, 768, 1023]) {
              await page.setViewportSize({ width, height: 900 });
              const m = await page.locator('section[aria-labelledby="ini-hacer-algo"]').evaluate((s) => {
                const caja = s.getBoundingClientRect();
                const lis = [...s.querySelectorAll('li')].map((li) => {
                  const r = li.getBoundingClientRect();
                  const boton = li.querySelector<HTMLElement>('a, button')!;
                  const rango = document.createRange();
                  rango.selectNodeContents(boton.lastChild!);
                  const lineas = [...new Set([...rango.getClientRects()].filter((q) => q.width > 1).map((q) => Math.round(q.top)))].length;
                  const sale = [...rango.getClientRects()].some((q) => q.width > 1 && (q.left < r.left - 0.5 || q.right > r.right + 0.5));
                  return { left: r.left, right: r.right, ancho: r.width, lineas, sale };
                });
                return { lis, izquierda: lis[0].left - caja.left, derecha: caja.right - lis.at(-1)!.right, grupo: lis.at(-1)!.right - lis[0].left };
              });
              const donde = `${width}, ${letra}`;
              expect(m.lis.length, donde).toBeGreaterThanOrEqual(3);
              for (const li of m.lis) expect(Math.abs(li.ancho - 104), donde).toBeLessThan(0.5);
              expect(Math.abs(m.grupo - 104 * m.lis.length), donde).toBeLessThan(0.5); // 416 con cuatro, 312 con tres
              expect(Math.abs(m.izquierda - m.derecha), donde).toBeLessThan(1);
              expect(m.lis.filter((li) => li.sale), donde).toEqual([]);
              if (letra === 'normal') expect(m.lis.map((li) => li.lineas), donde).toEqual(m.lis.map(() => 1));
            }
          }
        });
      });
    }

    test.describe('Gerencia', () => {
      test.use({ storageState: DUENA });
      test('los títulos de las secciones van al centro', async ({ page, isMobile }) => {
        test.skip(!isMobile, 'Solo teléfono');
        await visit(page, '/panel');
        await inicioListo(page);
        await quieta(page);
        for (const width of [600, 768, 1023]) {
          await page.setViewportSize({ width, height: 900 });
          const fuera = await page.locator('main section[aria-labelledby^="ini-"]').evaluateAll((ss) =>
            ss.flatMap((s) => {
              const h = s.querySelector('h2')!;
              if (!h.getClientRects().length) return [];
              const a = s.getBoundingClientRect();
              const rango = document.createRange();
              rango.selectNodeContents(h);
              const t = rango.getBoundingClientRect();
              // El texto que se ve, con su cuenta si la lleva («Te esperan · 7»); lo espaciado de las letras deja menos de 1 de más.
              const centro = (t.left + t.right) / 2;
              return Math.abs(centro - (a.left + a.right) / 2) > 1.5 ? [`${h.textContent}: ${Math.round(centro - (a.left + a.right) / 2)}`] : [];
            }),
          );
          expect(fuera, `${width}`).toEqual([]);
        }
      });
      test('«Te esperan» se reparte el ancho con tres tarjetas; con más, se desliza desde el margen', async ({ page, isMobile }) => {
        test.skip(!isMobile, 'Solo teléfono');
        const tarjetas = (p: Page) => p.locator('section[aria-labelledby="ini-te-esperan"] [data-tarjeta]');
        await visit(page, '/panel/muestrario/inicio?estado=cambios');
        await expect(tarjetas(page)).toHaveCount(3);
        await quieta(page);
        for (const [width, ancho] of [[600, 176], [768, 232], [1023, 317]] as const) {
          await page.setViewportSize({ width, height: 900 });
          const anchos = await tarjetas(page).evaluateAll((ts) => ts.map((t) => t.getBoundingClientRect().width));
          for (const a of anchos) expect(Math.abs(a - ancho), `${width}: ${anchos}`).toBeLessThan(1);
        }
        // En el Inicio de verdad: si caben, igual de anchas y de margen a margen; si no, la primera empieza en el margen de 24.
        await visit(page, '/panel');
        await inicioListo(page);
        await quieta(page);
        // Sin tarjetas no hay lista que medir: la semilla del Inicio (scripts/e2e-inicio.ts) debe dejar algo en «Te esperan».
        const conTarjetas = 'La semilla dejó «Te esperan» al día: sin tarjetas no hay cómo medir la tira';
        await expect(page.locator('section[aria-labelledby="ini-te-esperan"] ul [data-tarjeta]').first(), conTarjetas).toBeAttached();
        for (const width of [600, 768, 1023]) {
          await page.setViewportSize({ width, height: 900 });
          const m = await page.locator('section[aria-labelledby="ini-te-esperan"] ul').evaluate((ul) => {
            const ts = [...ul.querySelectorAll('[data-tarjeta]')].map((t) => t.getBoundingClientRect());
            return { n: ts.length, primera: ts[0]?.left ?? NaN, anchos: ts.map((t) => t.width), desliza: ul.scrollWidth > ul.clientWidth + 1 };
          });
          expect(m.n, `${width}: ${conTarjetas}`).toBeGreaterThan(0);
          const cabe = (width - 48 - 12 * (m.n - 1)) / m.n >= 168;
          expect(m.desliza, `${width}`).toBe(!cabe);
          expect(Math.round(m.primera), `${width}`).toBe(24);
          if (cabe) for (const a of m.anchos) expect(Math.abs(a - (width - 48 - 12 * (m.n - 1)) / m.n), `${width}`).toBeLessThan(1);
          else for (const a of m.anchos) expect(a, `${width}`).toBeGreaterThanOrEqual(168 - 0.5);
        }
      });
    });
  });

  // En computadora, «Hacer algo» (la columna derecha) y «Te esperan» (la izquierda) empiezan a la misma altura.
  for (const [quien, sesion] of [['Gerencia', DUENA], ['Recepción', RECEPCION], ['Coach', COACH_INICIO]] as const) {
    test.describe(`${quien}, en computadora`, () => {
      test.use({ storageState: sesion });
      test('«Hacer algo» y «Te esperan» a la misma altura', async ({ page, isMobile }) => {
        test.skip(isMobile, 'Solo computadora');
        await visit(page, '/panel');
        await inicioListo(page);
        await quieta(page);
        for (const width of [1024, 1280, 1440]) {
          await page.setViewportSize({ width, height: 900 });
          const [haz, esperan] = await Promise.all(['hacer-algo', 'te-esperan'].map((id) => page.locator(`section[aria-labelledby="ini-${id}"]`).boundingBox()));
          expect(haz!.x, `${width}`).toBeGreaterThan(esperan!.x + esperan!.width);
          expect(Math.abs(haz!.y - esperan!.y), `${width}`).toBeLessThan(1);
        }
      });
    });
  }

  /**
   * Las columnas, medidas en una copia de las piezas: a `altos` se les fija ese alto, `sin` se quedan sin nada (como una que
   * no tiene qué enseñar) y `cargando` llevan una forma de 148. Devuelve, por columna, qué aire hay sobre la primera y entre
   * una y otra, y cuánto sobra abajo de la más larga.
   */
  const columnas = (page: Page, caso: { altos?: Record<string, number>; sin?: string[]; cargando?: string[] }) =>
    page.evaluate(({ altos = {}, sin = [], cargando = [] }) => {
      const deId = (raiz: ParentNode, id: string) => raiz.querySelector(`[aria-labelledby="ini-${id}"]`)?.closest<HTMLElement>('.rise');
      const real = deId(document, 'te-esperan')!.parentElement!;
      const copia = real.cloneNode(true) as HTMLElement;
      const porId = (id: string) => deId(copia, id)!;
      const tocar: [HTMLElement, () => void][] = [];
      for (const [id, alto] of Object.entries(altos)) { const p = porId(id); tocar.push([p, () => void (p.style.height = `${alto}px`)]); }
      for (const id of sin) { const p = porId(id); tocar.push([p, () => void (p.innerHTML = '<!--$--><!--/$-->')]); }
      for (const id of cargando) { const p = porId(id); tocar.push([p, () => void (p.innerHTML = '<!--$?--><template></template><div aria-hidden="true" style="height:148px"></div><!--/$-->')]); }
      for (const [, hacer] of tocar) hacer();
      const piezas = [...copia.querySelectorAll<HTMLElement>('.rise')].filter((p) => !p.parentElement!.closest('.rise'));
      for (const p of piezas) p.style.animation = 'none';
      real.style.display = 'none';
      real.after(copia);
      const caja = copia.parentElement!.getBoundingClientRect();
      const arriba = copia.getBoundingClientRect().top;
      const porColumna = new Map<number, number[]>();
      const fin = new Map<number, number>();
      for (const p of piezas) {
        const r = p.getBoundingClientRect();
        if (!r.width) continue;
        const x = Math.round(r.left);
        porColumna.set(x, [...(porColumna.get(x) ?? []), Math.round((r.top - (fin.get(x) ?? arriba)) * 10) / 10]);
        fin.set(x, r.bottom);
      }
      const sobra = Math.round((caja.bottom - Math.max(...fin.values())) * 10) / 10;
      copia.remove();
      real.style.display = '';
      return { aires: [...porColumna].sort(([a], [b]) => a - b).map(([, aires]) => aires), sobra };
    }, caso);

  for (const [quien, sesion, izquierda, derecha] of [
    ['Gerencia', DUENA, ['te-esperan', 'celebrar', 'clases'], ['hacer-algo', 'seguimiento', 'numeros', 'ultimo']],
    ['Recepción', RECEPCION, ['te-esperan', 'celebrar', 'clases'], ['hacer-algo', 'seguimiento', 'numeros', 'ultimo']],
    ['Coach', COACH_INICIO, ['te-esperan', 'celebrar', 'clases'], ['hacer-algo', 'semana']],
  ] as const) {
    test.describe(`${quien}, las columnas`, () => {
      test.use({ storageState: sesion });
      test('cada una se apila por su lado, sin huecos', async ({ page, isMobile }) => {
        test.skip(isMobile, 'Solo computadora');
        await visit(page, '/panel');
        await inicioListo(page);
        for (const id of [...izquierda, ...derecha]) await expect(page.locator(`#ini-${id}`)).toBeVisible();
        const ultima = derecha.at(-1)!;
        const casos: Record<string, Parameters<typeof columnas>[1]> = {
          'como está': {},
          '«Te esperan» más baja': { altos: { 'te-esperan': 90, 'hacer-algo': 300 } },
          '«Te esperan» más alta': { altos: { 'te-esperan': 700, 'hacer-algo': 120 } },
          'la derecha más larga': { altos: { clases: 60, [ultima]: 1500 } },
          'la derecha más corta': { altos: { clases: 1500, [ultima]: 60 } },
          'sin nada que celebrar': { sin: ['celebrar'] },
          'un puesto sin clases': { sin: ['celebrar', 'clases'] },
          'sin «Te esperan»': { sin: ['te-esperan'] },
          'sin «Hacer algo»': { sin: ['hacer-algo'] },
          'sin nada más a la derecha': { sin: derecha.slice(1) },
          'solo las dos de arriba': { sin: ['celebrar', 'clases', ...derecha.slice(1)], altos: { 'te-esperan': 90, 'hacer-algo': 300 } },
          'todas cargando': { cargando: [...izquierda, ...derecha] },
          'cargando la de arriba': { cargando: ['te-esperan'], altos: { 'hacer-algo': 400 } },
          'cargando las de abajo': { cargando: ['clases', ultima], altos: { 'te-esperan': 500 } },
        };
        const anchos: Ancho[] = [{ width: 1024 }, { width: 1280 }, { width: 1440 }, { width: 1024, letra: 'mas-grande' }];
        for (const { width, letra } of anchos) {
          await page.setViewportSize({ width, height: 900 });
          await page.evaluate((l) => void (document.documentElement.dataset.letra = l), letra ?? 'normal');
          for (const [caso, datos] of Object.entries(casos)) {
            const quedan = (ids: readonly string[]) => ids.filter((id) => !datos.sin?.includes(id));
            // Con la letra grande a 1024 no caben dos: una sola, con todas. El aire crece con la letra.
            const esperadas = letra ? [[...quedan(izquierda), ...quedan(derecha)]] : [quedan(izquierda), quedan(derecha)].filter((c) => c.length);
            const aire = letra ? await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize) * 1.5) : 24;
            expect(await columnas(page, datos), `${width} ${letra ?? ''}, ${caso}`).toEqual({
              aires: esperadas.map((c) => c.map((_, i) => (i ? Math.round(aire * 10) / 10 : 0))),
              sobra: 0,
            });
          }
        }
      });
    });
  }
});

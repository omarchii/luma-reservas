import { expect, test } from '@playwright/test';
import { ANCHOS, LINEA_ICONO, iconoApp, revisarAccesibilidad, sesionAvisos, visit } from './alumna-helpers';
import { reload } from './helpers';

// Cada ancho con su alumna (scripts/e2e-prepare.ts): abrir la bandeja deja vistos sus avisos, así que las pruebas no
// dependen del orden ni del otro proyecto.
for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`la campana (${ancho})`, () => {
    test.use({ storageState: sesionAvisos('campana', ancho) });
    test.beforeEach(({}, info) => test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho'));

    test('está en las pestañas y en Congelar, y dice cuántos nuevos hay', async ({ page }) => {
      // Congelar la lleva en los dos anchos (D-32, punto 4). Tu camino y Todas mis clases, no: la ✕ va en su lugar
      // (`cerrar-hija.alumna.ts`).
      for (const ruta of ['/', '/mis-clases', '/paquetes', '/cuenta', '/congelar']) {
        await visit(page, ruta);
        // Una sola a la vista, sin importar el rol: así una del otro ancho visible por error también se nota.
        await expect(page.locator('[aria-label^="Tus avisos"]').filter({ visible: true })).toHaveCount(1);
        const campana = page.getByRole(ancho === 'compu' ? 'button' : 'link', { name: /^Tus avisos/ }).filter({ visible: true });
        await expect(campana).toHaveCount(1);
        await expect(campana).toHaveAccessibleName('Tus avisos, 2 nuevos');
      }
    });

    // D-63: con la sesión cerrada, «Elegir qué me avisan» no sirve: solo «Entrar».
    test('con la sesión cerrada, la bandeja dice «Entrar» y no trae «Elegir qué me avisan»', async ({ page }) => {
      const donde = ancho === 'compu' ? page.getByRole('dialog', { name: 'Tus avisos' }) : page.getByRole('main');
      // La página abre con su sesión y la bandeja se pide ya sin ella (la cerró en otra pestaña): sin cookies no marca nada.
      if (ancho === 'compu') {
        await visit(page, '/paquetes');
        await page.context().clearCookies();
        await page.getByRole('button', { name: /^Tus avisos/ }).click();
      } else {
        // La primera petición se corta para llegar a «Reintentar» con la página ya abierta.
        await page.route('**/*', (route) => (route.request().headers()['next-action'] ? route.abort() : route.fallback()));
        await visit(page, '/avisos');
        await expect(donde.getByRole('link', { name: 'Elegir qué me avisan' })).toBeVisible();
        await expect(donde.getByRole('button', { name: 'Reintentar' })).toBeVisible();
        await page.unroute('**/*');
        await page.context().clearCookies();
        await donde.getByRole('button', { name: 'Reintentar' }).click();
      }
      await expect(donde.getByRole('alert').getByRole('link', { name: 'Entrar' })).toBeVisible();
      await expect(donde.getByRole('link', { name: 'Elegir qué me avisan' })).toHaveCount(0);
    });

    if (ancho === 'compu') {
      test('abre la bandeja ahí mismo y la deja vista', async ({ page }) => {
        await visit(page, '/paquetes');
        // El nombre cambia al abrirla (ya no hay nuevos): se busca por el principio y el número se revisa aparte.
        const campana = page.getByRole('button', { name: /^Tus avisos/ });
        await expect(campana).toHaveAccessibleName('Tus avisos, 2 nuevos');
        await campana.click();
        const panel = page.getByRole('dialog', { name: 'Tus avisos' });
        await expect(panel.getByText('Aceptamos tu pausa')).toBeVisible();
        // D-63: sin «2 nuevos»; lo dice el punto de cada aviso (y el nombre de la campana, al lector de pantalla).
        await expect(panel.getByText(/\d nuevos?$/)).toHaveCount(0);
        await expect(panel.getByRole('region', { name: 'Nuevos' }).getByRole('link')).toHaveCount(2);
        await expect(page).toHaveURL(/\/paquetes$/);
        await revisarAccesibilidad(page);
        await page.keyboard.press('Escape');
        await expect(panel).toHaveCount(0);
        await expect(campana).toBeFocused();
        await expect(campana).toHaveAccessibleName('Tus avisos');
        await campana.click();
        await expect(panel.getByRole('region', { name: 'Ya los viste' })).toBeVisible();
        await expect(panel.getByRole('link', { name: 'Elegir qué me avisan' })).toHaveAttribute('href', '/cuenta/avisos');
        // Un aviso que lleva a la página donde ya está (/paquetes) igual cierra el panel.
        await panel.getByRole('link', { name: /Aceptamos tu pausa/ }).click();
        await expect(panel).toHaveCount(0);
        await expect(page).toHaveURL(/\/paquetes$/);
      });

      // A10 del C8: con Tab, al salir del panel se cierra (no se queda abierto encima de la página).
      test('la bandeja se cierra cuando el foco sale de ella', async ({ page }) => {
        await visit(page, '/paquetes');
        const campana = page.getByRole('button', { name: /^Tus avisos/ });
        await campana.click();
        const panel = page.getByRole('dialog', { name: 'Tus avisos' });
        await expect(panel.getByRole('region').first()).toBeVisible();
        // Shift+Tab desde el título vuelve a la campana, que es de la misma pieza: sigue abierta.
        await page.keyboard.press('Shift+Tab');
        await expect(campana).toBeFocused();
        await expect(panel).toBeVisible();
        await panel.getByRole('link', { name: 'Elegir qué me avisan' }).focus();
        await page.keyboard.press('Tab');
        await expect(panel).toHaveCount(0);
        await expect(campana).toHaveAttribute('aria-expanded', 'false');
      });

      // A12 del C8: «Nuevos», «Antes» y «Ya los viste» son títulos de verdad, debajo del título del panel.
      test('los grupos del panel son títulos de nivel 3', async ({ page }) => {
        await visit(page, '/paquetes');
        await page.getByRole('button', { name: /^Tus avisos/ }).click();
        const panel = page.getByRole('dialog', { name: 'Tus avisos' });
        await expect(panel.getByRole('heading', { level: 2, name: 'Tus avisos' })).toBeVisible();
        await expect(panel.getByRole('heading', { level: 3, name: /^(Nuevos|Antes|Ya los viste)$/ }).first()).toBeVisible();
      });

      test('si no se pudo cargar, «Reintentar»', async ({ page }) => {
        await visit(page, '/');
        await page.context().setOffline(true);
        await page.getByRole('button', { name: /^Tus avisos/ }).click();
        await expect(page.getByRole('alert').filter({ hasText: 'No pudimos cargar tus avisos.' })).toBeVisible();
        await page.context().setOffline(false);
        await page.getByRole('button', { name: 'Reintentar' }).click();
        await expect(page.getByRole('dialog', { name: 'Tus avisos' }).getByRole('region').first()).toBeVisible();
      });
    }
  });
}

// Tus avisos (tarea 18): la alumna `avisos-pagina-*`, no la de la campana (esa ya los dejó vistos).
for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Tus avisos (${ancho})`, () => {
    test.use({ storageState: sesionAvisos('pagina', ancho) });
    test.beforeEach(({}, info) => test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho'));

    test('lo nuevo arriba; al volver, ya lo viste; tocar uno abre su pantalla', async ({ page }) => {
      await visit(page, '/avisos');
      const main = page.getByRole('main');
      await expect(main.getByRole('heading', { level: 1, name: 'Tus avisos' })).toBeVisible();
      // D-63: sin «2 nuevos» ni «Marcar como leídos»: basta el punto de cada aviso, y se marcan solos al abrir.
      await expect(main.getByText(/\d nuevos?$/)).toHaveCount(0);
      await expect(main.getByText(/Marcar/)).toHaveCount(0);
      await expect(main.getByRole('region', { name: 'Nuevos' }).getByRole('link')).toHaveCount(2);
      // A12 del C8: los grupos son títulos de verdad bajo el h1; en computadora, «Qué te avisamos» también, con sus dos
      // partes debajo (h3). Se ven igual que antes.
      await expect(main.getByRole('heading', { level: 2, name: 'Nuevos' })).toBeVisible();
      if (ancho === 'compu') {
        const derecha = page.getByRole('complementary', { name: 'Qué te avisamos' });
        await expect(derecha.getByRole('heading', { level: 2, name: 'Qué te avisamos' })).toBeVisible();
        await expect(derecha.getByRole('heading', { level: 3, name: 'Por dónde' })).toBeVisible();
        await expect(derecha.getByRole('heading', { level: 3, name: 'De qué' })).toBeVisible();
      }
      if (ancho === 'cel') await expect(page.getByRole('button', { name: 'Cerrar tus avisos' })).toBeVisible();
      await revisarAccesibilidad(page);
      if (ancho === 'compu') {
        // Como el dibujo (`avpc-a`): abrir la página los dejó vistos, pero mientras enseñe «Nuevos» la campana del título
        // conserva su punto, y su panel enseña lo mismo que la página.
        const campana = page.getByRole('button', { name: /^Tus avisos/ });
        await expect(campana).toHaveAccessibleName('Tus avisos, 2 nuevos');
        await expect(campana.locator('i')).toHaveCount(1);
        await campana.click();
        const panel = page.getByRole('dialog', { name: 'Tus avisos' });
        await expect(panel.getByRole('region', { name: 'Nuevos' }).getByRole('link')).toHaveCount(2);
        await page.keyboard.press('Escape');
        await expect(panel).toHaveCount(0);
        await expect(campana).toHaveAccessibleName('Tus avisos, 2 nuevos');
        await expect(campana.locator('i')).toHaveCount(1);
        // Llega un aviso estando aquí: al volver a la app el número dice 1 (se finge la respuesta de esa acción una vez).
        // La página vuelve a pedir su bandeja, así que página, campana y panel dicen lo mismo, y la campana ya no regresa a
        // los 2 de antes (revisión de d098ced). Aquí el servidor no tiene uno nuevo: todo queda visto.
        // Se finge en el navegador (envolviendo `fetch`): desde Node, `reservas.localhost` no resuelve.
        await page.evaluate(() => {
          const original = window.fetch;
          const fingir = /"ok":true,"data":0\}/;
          window.fetch = async (...args) => {
            const res = await original(...args);
            if (document.documentElement.dataset.fingido || args[1]?.method !== 'POST') return res;
            const texto = await res.clone().text();
            if (!fingir.test(texto)) return res;
            document.documentElement.dataset.fingido = '1';
            return new Response(texto.replace(fingir, '"ok":true,"data":1}'), { status: res.status, headers: res.headers });
          };
          document.dispatchEvent(new Event('visibilitychange'));
        });
        await expect(page.locator('html[data-fingido]')).toBeAttached();
        await expect(main.getByRole('region', { name: 'Ya los viste' })).toBeVisible();
        await expect(main.getByRole('region', { name: 'Nuevos' })).toHaveCount(0);
        await expect(campana).toHaveAccessibleName('Tus avisos');
        await campana.click();
        await expect(panel.getByRole('region', { name: 'Ya los viste' })).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(panel).toHaveCount(0);
        await expect(campana).toHaveAccessibleName('Tus avisos');
        await expect(campana.locator('i')).toHaveCount(0);
        // Al salir de la página (sin recargar), lo del servidor: ya los vio.
        await main.getByRole('link', { name: 'Cuenta', exact: true }).click();
        await expect(page).toHaveURL(/\/cuenta$/);
        const otra = page.getByRole('button', { name: /^Tus avisos/ }).filter({ visible: true });
        await expect(otra).toHaveAccessibleName('Tus avisos');
        await expect(otra.locator('i')).toHaveCount(0);
      }
      await visit(page, '/avisos');
      await expect(main.getByRole('region', { name: 'Ya los viste' })).toBeVisible();
      // En computadora la campana sigue al final del título; en celular, en su lugar está la ✕.
      await expect(page.getByRole(ancho === 'compu' ? 'button' : 'link', { name: 'Tus avisos', exact: true }).filter({ visible: true })).toHaveCount(ancho === 'compu' ? 1 : 0);
      await main.getByRole('link', { name: /Te quedan 2 clases/ }).click();
      await expect(page).toHaveURL(/\/paquetes$/);
    });
  });

  if (ancho === 'cel') {
    // Con la alumna `avisos-elegir-cel`: no tiene avisos, así que abrir su bandeja no gasta nada (la de arriba se queda
    // con sus dos nuevos aunque esta corra antes o se reintente) ni toca sus interruptores (la tarea 19 los usa).
    test.describe(`Tus avisos, sus ligas (${ancho})`, () => {
      test.use({ storageState: sesionAvisos('elegir', ancho) });
      test.beforeEach(({}, info) => test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho'));

      test('«Elegir qué me avisan» lleva a elegir; la ✕ sin pantalla anterior va a Cuenta (D10)', async ({ page }) => {
        await visit(page, '/avisos');
        await expect(page.getByRole('link', { name: 'Elegir qué me avisan' })).toHaveAttribute('href', '/cuenta/avisos');
        // La ✕ de Tus avisos es la misma que la de las páginas hijas (D-32, punto 5): mismo lugar, tamaño, fondo y sombra.
        const forma = (l: import('@playwright/test').Locator) =>
          l.evaluate((e) => {
            const r = e.getBoundingClientRect();
            const s = getComputedStyle(e);
            return { x: r.x, y: r.y, w: r.width, h: r.height, fondo: s.backgroundColor, sombra: s.boxShadow };
          });
        const deAvisos = await forma(page.getByRole('button', { name: 'Cerrar tus avisos' }));
        expect(deAvisos.w).toBe(44);
        await visit(page, '/cuenta/avisos');
        expect(await forma(page.getByRole('link', { name: 'Regresar a Cuenta' }))).toEqual(deAvisos);
        await visit(page, '/avisos');
        await page.getByRole('button', { name: 'Cerrar tus avisos' }).click();
        await expect(page).toHaveURL(/\/cuenta$/);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      });

      test('crece desde la ✕ solo si se llegó tocando la campana', async ({ page }) => {
        const crece = page.locator('.a-avisos-crece');
        // Desde la campana: crece (en `next dev` también con el doble montaje del modo estricto).
        await visit(page, '/');
        await page.getByRole('link', { name: /^Tus avisos/ }).click();
        await expect(page).toHaveURL(/\/avisos$/);
        await expect(page.getByRole('heading', { level: 1, name: 'Tus avisos' })).toBeVisible();
        await expect(crece).toHaveCount(1);
        // Al volver con «atrás» desde otra página: entra quieta.
        await page.getByRole('link', { name: 'Elegir qué me avisan' }).click();
        await expect(page).toHaveURL(/\/cuenta\/avisos$/);
        await page.goBack();
        await expect(page.getByRole('heading', { level: 1, name: 'Tus avisos' })).toBeVisible();
        await expect(crece).toHaveCount(0);
        // Al recargar y al entrar directo, tampoco (ya hidratada: antes, la clase todavía no podría estar).
        await reload(page);
        await expect(page.getByRole('heading', { level: 1, name: 'Tus avisos' })).toBeVisible();
        await expect(crece).toHaveCount(0);
        await visit(page, '/avisos');
        await expect(page.getByRole('heading', { level: 1, name: 'Tus avisos' })).toBeVisible();
        await expect(crece).toHaveCount(0);
        // Una marca vieja (de una campana que no llegó a abrir la página) y una recarga: tampoco crece.
        await page.evaluate(() => sessionStorage.setItem('luma-avisos-desde-campana', '1'));
        await reload(page);
        await expect(page.getByRole('heading', { level: 1, name: 'Tus avisos' })).toBeVisible();
        // La ✕ ya leyó (y borró) la marca: si la página fuera a crecer por ella, ya habría crecido.
        await expect.poll(() => page.evaluate(() => sessionStorage.getItem('luma-avisos-desde-campana'))).toBeNull();
        await expect(crece).toHaveCount(0);
      });
    });
  }
}

// Elegir qué me avisan (tarea 19): la alumna `avisos-elegir-*`, que nadie más cambia (la de arriba solo mira sus ligas).
for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Elegir qué me avisan (${ancho})`, () => {
    test.use({ storageState: sesionAvisos('elegir', ancho) });
    test.beforeEach(async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      // El Chromium de las pruebas puede traer los avisos negados (`denied`: `filaApp` daría «bloqueado», sin interruptor).
      // Como en reservar.alumna.ts: como si nunca se le hubiera preguntado, y si se le pregunta, dice que no.
      await page.addInitScript(() => {
        Object.defineProperty(Notification, 'permission', { get: () => 'default' });
        Notification.requestPermission = async () => 'denied';
      });
    });

    test('Tu cuenta › Avisos lleva a elegir; los dos apagados avisan que quedan en la campana', async ({ page }) => {
      await visit(page, '/cuenta');
      // Renglón en celular, tarjeta del mosaico en computadora: las dos están en el DOM.
      await page.getByRole('link', { name: /^Avisos/ }).filter({ visible: true }).click();
      await expect(page).toHaveURL(/\/cuenta\/avisos$/);
      // Su cuenta trae «En la app» prendido y este navegador sin permiso: `falta-aqui`, con «Activar aquí».
      // En computadora el canal se llama «En el navegador» (`h-elg-1280` de la 4c).
      const app = page.getByRole('switch', { name: ancho === 'compu' ? 'En el navegador' : 'En la app' });
      const correo = page.getByRole('switch', { name: 'Correo' });
      await expect(app).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByRole('button', { name: 'Activar aquí' })).toBeVisible();
      await expect(page.getByText(ancho === 'compu' ? 'En esta computadora todavía no' : 'En este dispositivo todavía no')).toBeVisible();
      // `e-ya-elg-*` y `h-elg-1280-otro`: lo prendió otro dispositivo, y el renglón chico del canal lo dice (antes, «En este
      // dispositivo» en celular y «Avisos de tu navegador» en computadora).
      await expect(page.getByText(ancho === 'compu' ? 'En el navegador' : 'En la app', { exact: true }).filter({ visible: true })).toBeVisible();
      await expect(page.getByText('En otro dispositivo', { exact: true })).toBeVisible();
      await expect(page.getByText(/^En (este dispositivo|esta computadora)$/)).toHaveCount(0);
      await expect(page.getByText('Avisos de tu navegador')).toHaveCount(0);
      // «Dijo que no» con la cuenta prendida: la cuenta no se apaga (quitaría los avisos de sus otros aparatos); solo
      // sale cómo activarlo, sin «todavía no · Activar aquí» ni «Bloqueados».
      // A6 del C8: con el teclado; «Activar aquí» se va y el foco pasa al interruptor de «En la app», no a la página.
      await page.getByRole('button', { name: 'Activar aquí' }).focus();
      await page.keyboard.press('Enter');
      await expect(page.getByText(/^No se prendieron porque dijiste que no\./)).toBeVisible();
      await expect(app).toBeFocused();
      await expect(app).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByRole('button', { name: 'Activar aquí' })).toHaveCount(0);
      await expect(page.getByText('Bloqueados')).toHaveCount(0);
      await app.click();
      await expect(app).toHaveAttribute('aria-checked', 'false');
      await expect(app).toBeEnabled();
      await correo.click();
      await expect(correo).toHaveAttribute('aria-checked', 'false');
      await expect(page.getByRole('status').filter({ hasText: 'Con los dos apagados, tus avisos solo quedan en la campana.' })).toBeVisible();
      await revisarAccesibilidad(page);
      await visit(page, '/cuenta/avisos');
      await expect(correo).toHaveAttribute('aria-checked', 'false');
      await expect(app).toHaveAttribute('aria-checked', 'false');
      // Apagado y sin permiso aquí: al prenderlo se pide; dice que no y el interruptor se queda apagado.
      await expect(page.getByText('Al prenderlo, tu navegador te pide permiso')).toBeVisible();
      await app.click();
      await expect(page.getByText(/^No se prendieron porque dijiste que no\./)).toBeVisible();
      await expect(app).toHaveAttribute('aria-checked', 'false');
      await expect(page.getByText('Bloqueados')).toHaveCount(0);
      await correo.click();
      await expect(correo).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByText('Con los dos apagados')).toHaveCount(0);
    });

    if (ancho === 'compu') {
      test('/cuenta/avisos es la misma página que /avisos', async ({ page }) => {
        for (const ruta of ['/cuenta/avisos', '/avisos']) {
          await visit(page, ruta);
          await expect(page.getByRole('heading', { level: 1, name: 'Tus avisos' })).toBeVisible();
          // «Qué te avisamos» está también en la cabecera de celular (escondida): solo la que se ve.
          await expect(page.getByText('Qué te avisamos', { exact: true }).filter({ visible: true })).toHaveCount(1);
          await expect(page.getByRole('switch', { name: 'Correo' })).toBeVisible();
          await expect(page.getByText('En el navegador', { exact: true }).filter({ visible: true })).toBeVisible();
          await expect(page.getByRole('switch', { name: 'Recordatorio de tu clase' })).toBeVisible();
        }
      });
    } else {
      test('en un iPhone sin LÜMA en su inicio, con el ícono elegido en Ajustes', async ({ page }) => {
        await page.addInitScript(() => {
          delete (window as { PushManager?: unknown }).PushManager;
          Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)' });
        });
        await visit(page, '/cuenta/avisos');
        const renglon = page.getByRole('listitem').filter({ hasText: 'Pon LÜMA en tu inicio para recibirlos' });
        // El de inicio (la Ü en carbón sobre marfil): aquí nadie elige otro. Con otro guardado: tests/alumna-icono-elegido.test.tsx.
        await expect(renglon.locator('img')).toHaveAttribute('src', '/reservas/icono-apple-marfil-carbon.png');
        // 28 con esquinas de 8, con la línea fina por dentro (parte D de la 4c).
        expect(await iconoApp(renglon.locator('img'))).toEqual({ ancho: 28, alto: 28, radio: '8px', borde: '0px', linea: LINEA_ICONO });
      });

      test('celular: la ✕ a Cuenta en lugar de la campana, y sin la bandeja', async ({ page }) => {
        await visit(page, '/cuenta/avisos');
        await expect(page.getByRole('heading', { level: 1, name: 'Qué te avisamos' })).toBeVisible();
        // A12 del C8: en celular, sus dos partes van justo debajo del h1 (h2).
        await expect(page.getByRole('heading', { level: 2, name: 'Por dónde' })).toBeVisible();
        await expect(page.getByRole('heading', { level: 2, name: 'De qué' })).toBeVisible();
        await expect(page.getByRole('heading', { name: 'Tus avisos' })).toHaveCount(0);
        await expect(page.locator('[aria-label^="Tus avisos"]').filter({ visible: true })).toHaveCount(0);
        await page.getByRole('link', { name: 'Regresar a Cuenta' }).click();
        await expect(page).toHaveURL(/\/cuenta$/);
      });
    }

    test('dos interruptores seguidos: la respuesta del primero no pisa al segundo', async ({ page }) => {
      await visit(page, '/cuenta/avisos');
      const lugar = page.getByRole('switch', { name: 'Se liberó un lugar' });
      const paquete = page.getByRole('switch', { name: 'Tu paquete está por vencer' });
      await expect(lugar).toHaveAttribute('aria-checked', 'true');
      await expect(paquete).toHaveAttribute('aria-checked', 'true');
      // Las dos se detienen: la de «lugar» hasta que ya se tocó «paquete» (así se cruzan); la de «paquete» (Next manda
      // las acciones en fila: sale después) hasta el final, y luego se corta.
      let soltarLugar: (() => void) | null = null;
      let soltar: (() => void) | null = null;
      await page.route('**/*', async (r) => {
        const cuerpo = r.request().method() === 'POST' ? (r.request().postData() ?? '') : '';
        if (cuerpo.includes('"lugar"')) {
          await new Promise<void>((ok) => (soltarLugar = ok));
          await r.continue();
        } else if (cuerpo.includes('"paquete"')) {
          await new Promise<void>((ok) => (soltar = ok));
          await r.abort();
        } else await r.fallback();
      });
      await lugar.click();
      await expect.poll(() => soltarLugar !== null).toBe(true);
      await paquete.click();
      await expect(paquete).toHaveAttribute('aria-busy', 'true');
      (soltarLugar as (() => void) | null)?.();
      // Ya contestó el de «lugar» (guardado con «paquete» todavía prendido en el servidor): el segundo sigue como se tocó.
      await expect(lugar).toBeEnabled();
      await expect(lugar).toHaveAttribute('aria-checked', 'false');
      await expect(paquete).toHaveAttribute('aria-busy', 'true');
      await expect(paquete).toHaveAttribute('aria-checked', 'false');
      await expect.poll(() => soltar !== null).toBe(true);
      (soltar as (() => void) | null)?.();
      // El segundo no se guardó: solo él regresa; el primero se queda como quedó.
      await expect(page.getByRole('alert').filter({ hasText: 'No pudimos guardar el cambio. Inténtalo de nuevo.' })).toBeVisible();
      await expect(paquete).toHaveAttribute('aria-checked', 'true');
      await expect(lugar).toHaveAttribute('aria-checked', 'false');
      await page.unroute('**/*');
      // Como estaba, para la próxima vez.
      await lugar.click();
      await expect(lugar).toHaveAttribute('aria-checked', 'true');
      await expect(lugar).toBeEnabled();
    });

    test('no se guardó: el interruptor regresa y lo dice', async ({ page }) => {
      await visit(page, '/cuenta/avisos');
      const tema = page.getByRole('switch', { name: 'Recordatorio de tu clase' });
      const antes = await tema.getAttribute('aria-checked');
      await page.context().setOffline(true);
      await tema.click();
      // A11 del C8: es un error, como el de la bandeja: `alert`, no `status`.
      await expect(page.getByRole('alert').filter({ hasText: 'No pudimos guardar el cambio. Inténtalo de nuevo.' })).toBeVisible();
      await expect(tema).toHaveAttribute('aria-checked', antes ?? 'true');
      await expect(tema).toBeEnabled();
      await page.context().setOffline(false);
    });
  });
}

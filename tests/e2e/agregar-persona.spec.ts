import { expect, test, type Page } from '@playwright/test';
import { PERMISSION_GROUPS } from '../../src/lib/permissions/groups';
import { COACH, DUENA, revisarAccesibilidad, visit } from './helpers';
import { cancelarInvitacion, crearPuestoConPantalla, nuevaCon, quitarPuestoConPantalla, sacarDeSuPuesto, unico } from './puestos-comun';

// Agregar persona (plan de Ajustes, B6; spec parte 1, sección 9). Lo que escribe en la base va solo en computadora.
const NUEVA = '/panel/usuarios/nueva';
const CUENTA_RE = /\/panel\/usuarios\/[0-9a-f-]{36}$/;

/**
 * Detiene lo que manda Agregar persona: el servidor ya contestó (o no hubo internet) y la respuesta espera a `soltar`.
 * `sinCorreo`: la cuenta se crea, pero contesta que la invitación no salió.
 */
async function detener(page: Page, { sinInternet = false, sinCorreo = false } = {}) {
  const visto = { veces: 0, cambiadas: 0 };
  let soltar = () => {};
  const espera = new Promise<void>((ok) => (soltar = ok));
  await page.route(
    (url) => url.pathname === NUEVA,
    async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      visto.veces += 1;
      if (sinInternet) {
        await espera;
        return route.abort('internetdisconnected');
      }
      const response = await route.fetch();
      let body = await response.text();
      if (sinCorreo && body.includes('"inviteSent":true')) {
        body = body.replace('"inviteSent":true', '"inviteSent":false');
        visto.cambiadas += 1;
      }
      await espera;
      const headers = response.headers();
      delete headers['content-length']; // el cuerpo cambió de largo
      delete headers['content-encoding'];
      await route.fulfill({ response, headers, body });
    },
  );
  return { visto, soltar };
}

/** Nombre y correo; da el correo. */
async function llenar(page: Page, nombre: string) {
  const correo = `${nombre.toLowerCase()}-${Date.now()}@prueba.mx`;
  await page.getByLabel('Nombre', { exact: true }).fill(nombre);
  await page.getByLabel('Correo', { exact: true }).fill(correo);
  return correo;
}

test.describe('con Gerencia', () => {
  test.use({ storageState: DUENA });

  test('abre con Coach; otro puesto cambia «Al empezar va a poder» y el texto de la ficha', async ({ page }) => {
    await visit(page, NUEVA);
    await expect(page.getByRole('heading', { level: 1, name: 'Agregar persona' })).toBeVisible();
    await expect(page.getByText('Le llega un correo con un enlace para elegir su contraseña. Tú no necesitas saberla.')).toBeVisible();
    await expect(page.getByText('Después puedes afinar sus permisos', { exact: false })).toHaveCount(0);
    await expect(page.getByRole('radio', { name: 'Coach', exact: true })).toBeChecked();
    const resumen = page.getByRole('region', { name: 'Al empezar va a poder' });
    await expect(resumen.getByRole('heading', { level: 2 })).toHaveText(/^Coach · \d+ permisos?$/);
    await expect(page.getByText('Así su foto sale sola en el panel y podrá proponer cambios a su presentación y su foto.')).toBeVisible();

    await page.getByRole('radio', { name: 'Recepción', exact: true }).check();
    await expect(resumen.getByRole('heading', { level: 2 })).toHaveText(/^Recepción · \d+ permisos?$/);
    // La ficha se ofrece a cualquier puesto; «podrá proponer…» solo con perfil.proponer.
    await expect(page.getByLabel('¿Cuál es su ficha en el equipo?')).toBeVisible();
    await expect(page.getByText('Así su foto sale sola en el panel.', { exact: true })).toBeVisible();
    await expect(page.getByLabel('¿Cuál es su ficha en el equipo?').locator('option').first()).toHaveText('Todavía no tiene ficha');

    // Con el teclado: las flechas cambian de puesto (Coach, Recepción, Gerencia y luego los agregados).
    await page.getByRole('radio', { name: 'Recepción', exact: true }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('radio', { name: 'Gerencia', exact: true })).toBeChecked();
    await revisarAccesibilidad(page);
  });

  test('«Al empezar va a poder»: a la derecha en computadora; en celular, debajo de las tarjetas', async ({ page, isMobile }) => {
    await visit(page, NUEVA);
    const resumen = (await page.getByRole('region', { name: 'Al empezar va a poder' }).boundingBox())!;
    const tarjetas = (await page.getByRole('group', { name: '¿Qué va a hacer en el panel?' }).boundingBox())!;
    const ficha = (await page.getByLabel('¿Cuál es su ficha en el equipo?').boundingBox())!;
    if (isMobile) {
      expect(resumen.y).toBeGreaterThanOrEqual(tarjetas.y + tarjetas.height - 1);
      expect(resumen.y).toBeLessThan(ficha.y);
    } else {
      expect(resumen.x).toBeGreaterThan(tarjetas.x + tarjetas.width);
    }
  });

  test('llega con el puesto de ?puesto= y con la ficha de ?ficha=', async ({ page }) => {
    await visit(page, `${NUEVA}?puesto=recepcion`);
    await expect(page.getByRole('radio', { name: 'Recepción', exact: true })).toBeChecked();
    await visit(page, `${NUEVA}?puesto=p_noexiste00`);
    await expect(page.getByRole('radio', { name: 'Coach', exact: true })).toBeChecked();

    const opcion = page.getByLabel('¿Cuál es su ficha en el equipo?').locator('option').nth(1);
    test.skip((await opcion.count()) === 0, 'No queda ninguna ficha sin cuenta en esta base.');
    const id = (await opcion.getAttribute('value'))!;
    const nombre = (await opcion.textContent())!.trim();
    await visit(page, `${NUEVA}?ficha=${id}`);
    await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue(nombre);
    await expect(page.getByLabel('¿Cuál es su ficha en el equipo?')).toHaveValue(id);
    await expect(page.getByRole('radio', { name: 'Coach', exact: true })).toBeChecked();
  });

  test('invita a alguien a un puesto agregado (la pantalla no manda permisos, duda 7)', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Escribe en la base: solo en computadora.');
    const puesto = unico('Redes', info);
    const clave = await crearPuestoConPantalla(page, puesto, [{ grupo: 'Tu página', permiso: 'Editar el equipo' }]);
    await visit(page, nuevaCon(clave));
    await expect(page.getByRole('radio', { name: puesto, exact: true })).toBeChecked();
    await expect(page.locator('[data-chicas]')).toBeVisible();
    const resumen = page.getByRole('region', { name: 'Al empezar va a poder' });
    await expect(resumen.getByRole('heading', { level: 2 })).toHaveText(`${puesto} · 1 permiso`);
    await expect(resumen.getByText(/^1 de \d+$/)).toBeVisible();
    // Solo Tu página trae algo: los demás grupos dicen «Nada».
    await expect(resumen.getByText('Nada', { exact: true })).toHaveCount(PERMISSION_GROUPS.length - 1);

    const correo = await llenar(page, 'Sofi');
    await page.getByRole('button', { name: 'Mandar invitación' }).click();
    await expect(page).toHaveURL(CUENTA_RE);
    await expect(page.getByText(`Invitación enviada a ${correo}.`, { exact: false })).toBeVisible();
    await sacarDeSuPuesto(page, new URL(page.url()).pathname, 'Sofi');
    await quitarPuestoConPantalla(page, clave);
  });

  test('lo que falta se dice en su campo, sin mandar nada; el error se quita al escribir', async ({ page }) => {
    await visit(page, NUEVA);
    const nombre = page.getByLabel('Nombre', { exact: true });
    const correo = page.getByLabel('Correo', { exact: true });
    await correo.fill('sofi@');
    await page.getByRole('button', { name: 'Mandar invitación' }).click();
    await expect(page.getByText('Escribe su nombre.')).toBeVisible();
    await expect(page.getByText('A este correo le falta algo.', { exact: false })).toBeVisible();
    await expect(nombre).toBeFocused();
    await revisarAccesibilidad(page);
    await nombre.fill('Sofi');
    await expect(page.getByText('Escribe su nombre.')).toHaveCount(0);

    // Un correo que ya entra al panel: lo dice el servidor, en su campo.
    await correo.fill('coach@prueba.mx');
    await page.getByRole('button', { name: 'Mandar invitación' }).click();
    await expect(page.locator('#correo-error')).toBeVisible();
    await expect(correo).toBeFocused();
    await expect(page).toHaveURL(new RegExp(`${NUEVA}$`));
  });

  test('sin internet: el error toma el lugar de «Le llega un correo…», se ve sin buscarlo y no se pierde nada', async ({ page }) => {
    await visit(page, NUEVA);
    const correo = await llenar(page, 'Nadia');
    await page.getByRole('radio', { name: 'Recepción', exact: true }).check();
    const { visto, soltar } = await detener(page, { sinInternet: true });
    await page.getByRole('button', { name: 'Mandar invitación' }).dblclick();
    await expect(page.getByRole('button', { name: 'Mandando…' })).toBeVisible();

    // Mientras manda no se cambia nada: no iría en lo mandado.
    await expect.soft(page.getByLabel('Nombre', { exact: true })).not.toBeEditable();
    await page.getByRole('radio', { name: 'Gerencia', exact: true }).click();
    await expect.soft(page.getByRole('radio', { name: 'Recepción', exact: true })).toBeChecked();

    soltar();
    const error = page.locator('main').getByRole('alert');
    await expect(error).toHaveText('No se pudo mandar la invitación. Revisa tu internet y vuelve a intentar.');
    await expect(error).toBeInViewport();
    expect(visto.veces).toBe(1);
    await expect(page.getByText('Le llega un correo con un enlace', { exact: false })).toHaveCount(0);
    await expect(page.getByLabel('Correo', { exact: true })).toHaveValue(correo);
    await expect(page.getByRole('radio', { name: 'Recepción', exact: true })).toBeChecked();
    await expect(page.getByRole('button', { name: 'Mandar invitación' })).toBeEnabled();
    await page.unrouteAll({ behavior: 'wait' });
  });

  test('si la cuenta se creó pero la invitación no salió, dice las dos cosas y abre su cuenta', async ({ page }) => {
    // En los dos tamaños: en celular su cuenta es una hoja, y el aviso va encima.
    await visit(page, NUEVA);
    await llenar(page, 'Renata');
    const { visto, soltar } = await detener(page, { sinCorreo: true });
    soltar();
    await page.getByRole('button', { name: 'Mandar invitación' }).click();
    const aviso = page.getByText('La invitación de Renata no salió. Mándala otra vez desde su cuenta.');
    await expect(aviso).toBeVisible();
    await expect(page).toHaveURL(CUENTA_RE);
    expect(visto.cambiadas).toBe(1);
    // No se va solo (los demás duran 4 s): se cierra con su ✕, y su cuenta sigue ahí.
    await page.waitForTimeout(5_000);
    await expect(aviso).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar aviso' }).click();
    await expect(aviso).toHaveCount(0);
    await expect(page).toHaveURL(CUENTA_RE);
    await expect(page.getByRole('button', { name: 'Volver a mandar la invitación' })).toBeVisible();
    await page.unrouteAll({ behavior: 'wait' });
  });

  // El aviso se queda hasta cerrarlo: si siguiera después de arreglarlo, invitaría a mandarla otra vez y eso anula el enlace bueno.
  for (const como of ['volver a mandarla', 'cambiarle el correo', 'cancelarla'] as const) {
    test(`la invitación no salió: al ${como}, el aviso se quita solo`, async ({ page }, info) => {
      test.skip(como !== 'volver a mandarla' && info.project.name !== 'computadora', 'Basta con un tamaño.');
      await visit(page, NUEVA);
      await llenar(page, 'Noemi');
      const { soltar } = await detener(page, { sinCorreo: true });
      soltar();
      await page.getByRole('button', { name: 'Mandar invitación' }).click();
      const aviso = page.getByText('La invitación de Noemi no salió.', { exact: false });
      await expect(aviso).toBeVisible();
      await expect(page).toHaveURL(CUENTA_RE);
      await page.unrouteAll({ behavior: 'wait' });
      if (como === 'volver a mandarla') {
        await page.getByRole('button', { name: 'Volver a mandar la invitación' }).click();
        await expect(page.getByText('Listo. Le mandamos la invitación otra vez a Noemi.')).toBeVisible();
      } else if (como === 'cambiarle el correo') {
        await page.getByRole('button', { name: 'Su nombre y su correo' }).click();
        const hoja = page.getByRole('dialog', { name: 'El nombre y el correo de Noemi' });
        await hoja.getByLabel('Correo').fill(`noemi-otro-${Date.now()}@prueba.mx`);
        await hoja.getByRole('button', { name: 'Guardar' }).click();
        await expect(page.getByText('Listo. Le mandamos la invitación a noemi-otro-', { exact: false })).toBeVisible();
      } else {
        await page.getByRole('button', { name: 'Cancelar la invitación' }).click();
        await page.getByRole('dialog', { name: '¿Cancelar la invitación de Noemi?' }).getByRole('button', { name: 'Sí, cancelarla' }).click();
        await expect(page.getByText('Listo. Se canceló la invitación de Noemi.')).toBeVisible();
      }
      await expect(aviso).toHaveCount(0);
    });
  }

  // La tableta es de varias personas: quien entra después no lee el aviso de quien se fue. La sesión de Gerencia es la de todas
  // las pruebas, así que el servidor no la cierra: el navegador la suelta como si sí.
  for (const como of ['cerrar sesión', 'cerrar en todos los dispositivos', 'que la sesión se acabe sola'] as const) {
    test(`la invitación no salió: al ${como}, el aviso no llega a Entrar`, async ({ page, context }, info) => {
      test.skip(info.project.name !== 'computadora', 'Basta con un tamaño.');
      await visit(page, NUEVA);
      await llenar(page, 'Irene');
      const { soltar } = await detener(page, { sinCorreo: true });
      soltar();
      await page.getByRole('button', { name: 'Mandar invitación' }).click();
      const aviso = page.getByText('La invitación de Irene no salió.', { exact: false });
      await expect(aviso).toBeVisible();
      await expect(page).toHaveURL(CUENTA_RE);
      const cuenta = new URL(page.url()).pathname;
      await page.unrouteAll({ behavior: 'wait' });

      const sesion = await context.cookies();
      await page.getByRole('link', { name: 'Ximena, tu cuenta' }).click();
      await expect(page).toHaveURL(/\/panel\/cuenta$/);
      await expect(aviso).toBeVisible(); // en el panel sigue
      if (como === 'que la sesión se acabe sola') {
        await context.clearCookies();
        await page.getByRole('navigation', { name: 'Menú principal' }).getByRole('link', { name: 'Ajustes' }).click();
      } else {
        await page.route(/\/api\/auth\/(sign-out|revoke-sessions)$/, async (route) => {
          await context.clearCookies();
          await route.fulfill({ json: { success: true, status: true } });
        });
        if (como === 'cerrar sesión') await page.getByRole('main').getByRole('button', { name: 'Cerrar sesión' }).click();
        else {
          await page.getByRole('button', { name: 'Cerrar en todos mis dispositivos' }).click();
          await page.getByRole('button', { name: 'Sí, cerrar en todos' }).click();
        }
      }
      await expect(page).toHaveURL(/\/entrar/);
      await expect(page.getByRole('heading', { name: 'Entra al panel' })).toBeVisible();
      await expect(aviso).toHaveCount(0);

      await page.unrouteAll({ behavior: 'wait' });
      await context.addCookies(sesion);
      await visit(page, cuenta);
      await cancelarInvitacion(page, 'Irene');
    });
  }

  test('si se sale mientras manda, el aviso sale pero no lo lleva a la cuenta', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Escribe en la base: solo en computadora.');
    await visit(page, NUEVA);
    const correo = await llenar(page, 'Vania');
    const { soltar } = await detener(page);
    await page.getByRole('button', { name: 'Mandar invitación' }).click();
    await expect(page.getByRole('button', { name: 'Mandando…' })).toBeVisible();
    await page.getByRole('navigation', { name: 'Dónde estás' }).getByRole('link', { name: 'Ajustes' }).click();
    await page.getByRole('alertdialog', { name: '¿Salir sin guardar?' }).getByRole('button', { name: 'Salir sin guardar' }).click();
    soltar(); // contesta antes o después de que cargue la otra: en los dos casos se queda donde pidió
    await expect(page.getByText(`Invitación enviada a ${correo}.`, { exact: false })).toBeVisible();
    await expect(page).toHaveURL(/\/panel\/ajustes$/);
    await page.waitForTimeout(700);
    await expect(page).toHaveURL(/\/panel\/ajustes$/);
    await page.unrouteAll({ behavior: 'wait' });
  });

  test('un nombre de 24 letras sin espacios y la letra «Más grande» no se salen, en todos los anchos', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Escribe en la base: solo en computadora (aquí se prueban todos los anchos).');
    const puesto = unico('WWWWWWWWWWWWWW', info).replace(/ /g, 'W').padEnd(24, 'W');
    const clave = await crearPuestoConPantalla(page, puesto, [{ grupo: 'Tu página', permiso: 'Editar el equipo' }]);
    for (const width of [390, 768, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await visit(page, nuevaCon(clave));
      await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
      await expect(page.getByRole('region', { name: 'Al empezar va a poder' })).toBeVisible();
      // Nada se sale de la página, de su tarjeta de puesto ni de «Al empezar va a poder».
      const fuera = await page.evaluate(() => {
        const main = document.querySelector('main')!;
        const cajas = [...main.querySelectorAll<HTMLElement>('label:has(input[type=radio]), section[aria-label="Al empezar va a poder"]')].filter((c) => c.offsetParent);
        return {
          // Lo elegido en la ficha cabe en su lista: se mide su texto contra lo que queda entre los márgenes.
          ficha: (() => {
            const s = main.querySelector<HTMLSelectElement>('#ficha')!;
            const c = getComputedStyle(s);
            const lienzo = document.createElement('canvas').getContext('2d')!;
            lienzo.font = `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`;
            return lienzo.measureText(s.selectedOptions[0].text).width <= s.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight);
          })(),
          pagina: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          cajas: cajas.filter((c) => [...c.querySelectorAll('b, em, h2')].some((x) => x.getBoundingClientRect().right > c.getBoundingClientRect().right + 1 || x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline')).map((c) => c.textContent),
        };
      });
      expect(fuera, `a ${width}`).toEqual({ ficha: true, pagina: 0, cajas: [] });
    }
    await quitarPuestoConPantalla(page, clave);
  });

  test('«Ese puesto ya no existe. Elige otro.» va arriba y las tarjetas se vuelven a leer', async ({ page, context }, info) => {
    test.skip(info.project.name !== 'computadora', 'Escribe en la base: solo en computadora.');
    const puesto = unico('Ventas', info);
    const clave = await crearPuestoConPantalla(page, puesto, [{ grupo: 'Alumnas', permiso: 'Ver a las alumnas' }]);
    await visit(page, nuevaCon(clave));
    await llenar(page, 'Lupita');

    const otra = await context.newPage();
    await quitarPuestoConPantalla(otra, clave);
    await otra.close();

    const mandar = page.getByRole('button', { name: 'Mandar invitación' });
    await mandar.click();
    const error = page.locator('main').getByRole('alert');
    await expect(error).toHaveText('Ese puesto ya no existe. Elige otro.');
    await expect(error).toBeFocused();
    await expect(page.getByText('Le llega un correo con un enlace', { exact: false })).toHaveCount(0);
    await expect(page.getByRole('radio', { name: puesto, exact: true })).toHaveCount(0);
    await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('Lupita');
    await expect(mandar).toBeDisabled();
    await page.getByRole('radio', { name: 'Coach', exact: true }).check();
    await expect(mandar).toBeEnabled();
    await expect(page.getByText('Le llega un correo con un enlace', { exact: false })).toBeVisible();
  });
});

test.describe('con la coach', () => {
  test.use({ storageState: COACH });

  test('sin cuentas.gestionar, Agregar persona es «sin acceso»', async ({ page }) => {
    await visit(page, NUEVA);
    await expect(page.getByText('Esta parte no está en tu cuenta')).toBeVisible();
  });
});

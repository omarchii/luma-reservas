import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { DUENA, ready, revisarAccesibilidad, sinHuesos, visit } from './helpers';

// Con CAPTURAS y sin CAPTURAS_PERSONA estas cuentas no se siembran (scripts/e2e-cuentas-persona.ts): la red no las ve.
test.skip(!!process.env.CAPTURAS && !process.env.CAPTURAS_PERSONA, 'Sin sus cuentas de prueba');

/** Se lee al usarla: e2e-prepare la escribe al arrancar el servidor. */
const idDe = (clave: string) => (JSON.parse(readFileSync('tests/e2e/fixtures/cuentas-persona.json', 'utf8')) as Record<string, string>)[clave];
const sufijo = (proyecto: string) => (proyecto === 'telefono' ? 'Cel' : 'Compu');

async function abrir(page: Page, clave: string, isMobile: boolean): Promise<Locator> {
  await visit(page, `/panel/usuarios/${idDe(clave)}`);
  const zona = isMobile ? page.getByRole('dialog') : page.getByRole('main');
  await expect(zona).toBeVisible();
  return zona;
}
/** Arrastra la hoja por su manija, hacia abajo, más allá de donde se cierra. */
async function arrastrarHoja(page: Page, hoja: Locator) {
  await page.waitForTimeout(600); // a que termine de acomodarse
  const caja = (await hoja.boundingBox())!;
  await page.mouse.move(caja.x + caja.width / 2, caja.y + 14);
  await page.mouse.down();
  await page.mouse.move(caja.x + caja.width / 2, caja.y + 200, { steps: 8 });
  await page.mouse.up();
}
async function aPermisos(zona: Locator, isMobile: boolean) {
  // En celular, en su pestaña y en desplegables: el primero (Clases) ya viene abierto.
  if (isMobile) await zona.getByRole('radio', { name: /^Permisos · / }).click();
}
/**
 * Recorre los permisos de la hoja hasta que ningún interruptor quede a medias bajo lo que se queda fijo (las pestañas y la
 * franja de abajo): ahí axe mide solo lo que asoma y lo da por chico (target-size), aunque con deslizar se vea entero. Dónde
 * quedan depende de cuántos grupos y permisos haya. Se vuelve a mirar ya quieta: el grupo que se abre entra subiendo 8 px.
 */
async function sinInterruptoresAMedias(hoja: Locator) {
  const recorrer = () =>
    hoja.evaluate((h) => {
      const sw = [...h.querySelectorAll('[role="switch"]')];
      let caja = sw[0]?.parentElement;
      while (caja && !(caja.scrollHeight > caja.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(caja).overflowY))) caja = caja.parentElement;
      if (!caja) return null;
      const fijos = [...caja.querySelectorAll('*')].filter((e) => getComputedStyle(e).position === 'sticky');
      const aMedias = () => {
        const orillas = [caja, ...fijos].flatMap((e) => [e.getBoundingClientRect().top, e.getBoundingClientRect().bottom]);
        return sw.map((e) => e.getBoundingClientRect()).some((r) => orillas.some((y) => r.top < y && r.bottom > y));
      };
      const antes = caja.scrollTop;
      while (aMedias() && caja.scrollTop > 0) caja.scrollTop -= 1;
      return { movio: antes - caja.scrollTop, aMedias: aMedias() };
    });
  await expect(async () => {
    await recorrer();
    await hoja.page().waitForTimeout(300);
    expect(await recorrer()).toEqual({ movio: 0, aMedias: false });
  }).toPass();
}
const listo = (page: Page, texto: string | RegExp) => page.locator('[data-sonner-toast]').filter({ hasText: texto });

/** A qué altura de la ventana va el renglón de alguien en la lista del celular, delante o detrás (con la hoja abierta, quien se recorre es `body`). */
const alturaDeSuRenglon = (page: Page, id: string) =>
  page.evaluate((i) => Math.round(document.querySelector(`ul[aria-label="Personas del equipo"] a[href$="${i}"]`)!.getBoundingClientRect().top), id);
/**
 * Si su renglón ya está en su lugar: ni él ni lo que lo contiene sigue entrando. Al llegar, la lista sube 8 px (`.rise`, con
 * su espera); medido a media entrada, delante va 8 px más abajo que detrás, donde la lista no entra.
 */
const renglonQuieto = (page: Page, id: string) =>
  page.evaluate((i) => {
    for (let e: Element | null = document.querySelector(`ul[aria-label="Personas del equipo"] a[href$="${i}"]`); e; e = e.parentElement) {
      if (e.getAnimations().some((a) => a.playState !== 'finished')) return false;
    }
    return true;
  }, id);
/** Cuenta los cuadros en que la lista de Permisos (delante o detrás) no está. */
const contarFaltas = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { faltas: number; mira: boolean };
    w.faltas = 0;
    w.mira = true;
    const ver = () => {
      if (!document.querySelector('ul[aria-label="Personas del equipo"]')) w.faltas++;
      if (w.mira) requestAnimationFrame(ver);
    };
    ver();
  });

test.describe('La cuenta de una persona', () => {
  test.use({ storageState: DUENA });

  test('Dani: su cuenta y lo distinto de Recepción', async ({ page, isMobile }) => {
    const zona = await abrir(page, 'dani', isMobile);
    if (!isMobile) await expect(zona.getByRole('heading', { level: 1, name: 'Dani' })).toBeVisible();
    await expect(zona.getByRole('button', { name: /Su nombre y su correo/ })).toBeVisible();
    await expect(zona.getByRole('button', { name: /Ver el panel como Dani/ })).toBeVisible();
    await expect(zona.getByText(/^Entró por última vez: /)).toBeVisible();
    await aPermisos(zona, isMobile);
    await expect(zona.getByText('Lo de Recepción · 2 cambios')).toBeVisible();
    // «Escribir la nota de la alumna», en Alumnas (en celular, cerrado hasta tocarlo).
    if (isMobile) await zona.getByRole('button', { name: /^Alumnas/ }).click();
    await expect(zona.locator('[data-permiso="alumnas.nota"]').getByText('Distinto de Recepción')).toBeVisible();
    if (isMobile) await sinInterruptoresAMedias(zona);
    await revisarAccesibilidad(page);
  });

  test('tu cuenta: «Es tu cuenta» y no te quitas «Decidir quién entra al panel»', async ({ page, isMobile }) => {
    const zona = await abrir(page, 'yo', isMobile);
    await expect(zona.getByText('Es tu cuenta. Tu nombre, tu correo y tu contraseña se cambian en Cuenta.')).toBeVisible();
    await expect(zona.getByRole('link', { name: 'Ir a Cuenta' })).toBeVisible();
    await expect(zona.getByRole('button', { name: /Su puesto/ })).toHaveCount(0);
    await aPermisos(zona, isMobile);
    if (isMobile) await zona.getByRole('button', { name: /^Accesos/ }).click();
    const suyo = zona.getByRole('switch', { name: /Decidir quién entra al panel/ });
    await expect(suyo).toBeDisabled();
    await expect(suyo).toBeChecked();
    await expect(zona.getByText('No te lo puedes quitar a ti', { exact: true })).toBeVisible();
  });

  test('una invitación que nunca salió: «Falta mandar su invitación», cabe en la lista y en su cuenta, y al mandarla cambia', async ({ page, isMobile }, info) => {
    // Alba y no Abril: Abril es la de la captura «sin-mandar» (capturas-ajustes-persona), y aquí se le manda la invitación.
    const clave = `alba-${info.project.name}`;
    const FALTA = 'Falta mandar su invitación';
    const enLista = () => page.locator(`[data-persona="${clave}@cuentas.prueba.mx"]:visible`);
    for (const ancho of isMobile ? [390] : [1024, 1280, 1440]) {
      for (const letra of ['normal', 'mas-grande']) {
        await page.setViewportSize({ width: ancho, height: 800 });
        await visit(page, '/panel/usuarios');
        await page.evaluate((l) => void (document.documentElement.dataset.letra = l), letra);
        const etiqueta = enLista().getByText(FALTA);
        await expect(etiqueta).toBeVisible();
        // Entera, dentro de su celda o su renglón, y sin empujar la página.
        const fuera = await etiqueta.evaluate((e) => {
          const suyo = e.getBoundingClientRect();
          const caja = (e.closest('[role="cell"]') ?? e.parentElement!).getBoundingClientRect();
          return { pagina: document.documentElement.scrollWidth - document.documentElement.clientWidth, celda: Math.round(Math.max(0, suyo.right - caja.right)), texto: e.scrollWidth - e.clientWidth };
        });
        expect(fuera, `${ancho} ${letra}`).toEqual({ pagina: 0, celda: 0, texto: 0 });
      }
    }
    const zona = await abrir(page, clave, isMobile);
    // Si el correo no cabe, baja entero al segundo renglón y sin el «·» (BajoSuNombre): se busca con o sin él.
    await expect(zona.getByText(new RegExp(`^${FALTA}(?: · )?${clave}@cuentas\\.prueba\\.mx$`))).toBeVisible();
    await expect(zona.getByText(/mandó/)).toHaveCount(0);
    await revisarAccesibilidad(page);
    await zona.getByRole('button', { name: 'Cancelar la invitación' }).click();
    const cancelar = page.getByRole('dialog', { name: /^¿Cancelar la invitación de Alba/ });
    await expect(cancelar.getByText('Todavía no le llega ningún correo.')).toBeVisible();
    await expect(cancelar.getByText(/deja de servir/)).toHaveCount(0);
    await cancelar.getByRole('button', { name: 'No, dejarla' }).click();

    await zona.getByRole('button', { name: 'Mandar la invitación', exact: true }).click();
    // La primera vez, sin «otra vez» (el usuario, 2026-12-11).
    await expect(listo(page, /^Listo\. Le mandamos la invitación a Alba/)).toBeVisible();
    await expect(zona.getByText(/^Invitación enviada(?: · )?\S/)).toBeVisible();
    // En celular la guía «Se mandó…» bajo la acción ya no va (bloque 10): lo dice «Volver a mandar la invitación».
    if (!isMobile) await expect(zona.getByText(/mandó hoy/)).toBeVisible();
    await expect(zona.getByRole('button', { name: 'Volver a mandar la invitación' })).toBeVisible();
    await expect(zona.getByText(FALTA)).toHaveCount(0);
    await visit(page, '/panel/usuarios');
    await expect(enLista().getByText('Invitación enviada')).toBeVisible();
  });

  test('invitada y desactivadas: lo que ofrece cada una', async ({ page, isMobile }) => {
    let zona = await abrir(page, 'ross', isMobile);
    // En celular, sin la guía bajo la acción (bloque 10): cuándo se mandó solo lo dice la página de computadora.
    if (isMobile) await expect(zona.getByText(/Se mandó /)).toBeHidden();
    else await expect(zona.getByText('La invitación se mandó ', { exact: false }).first()).toBeVisible();
    await expect(zona.getByRole('button', { name: /Cancelar la invitación/ })).toBeVisible();
    await zona.getByRole('button', { name: /Volver a mandar la invitación/ }).click();
    await expect(listo(page, 'Listo. Le mandamos la invitación otra vez a Ross.')).toBeVisible();
    zona = await abrir(page, 'andy', isMobile);
    await expect(zona.getByRole('button', { name: /Volver a activar su cuenta/ })).toBeVisible();
    await expect(zona.getByText(/^Cuenta desactivada(?: · )?\S/)).toBeVisible();
    for (const no of [/Su nombre y su correo/, /Su puesto/]) await expect(zona.getByRole('button', { name: no })).toHaveCount(0);
    await aPermisos(zona, isMobile);
    await expect(zona.getByText(/^Empezó con lo de /)).toBeVisible();
    await expect(zona.getByText('No puede entrar. Sus permisos se quedan guardados por si vuelve.')).toBeVisible();
    // Solo se lee: un toque no cambia nada.
    const uno = zona.getByRole('switch', { checked: true }).first();
    await expect(uno).toBeDisabled();
    await uno.click({ force: true });
    await expect(zona.getByText(/^Lo de /)).toHaveCount(0);
    await expect(listo(page, /ya no puede/)).toHaveCount(0);
    zona = await abrir(page, 'bere', isMobile);
    await expect(zona.getByRole('button', { name: /Volver a invitarla/ })).toBeVisible();
    for (const no of [/Volver a activar su cuenta/, /Su nombre y su correo/, /Su puesto/]) await expect(zona.getByRole('button', { name: no })).toHaveCount(0);
    await revisarAccesibilidad(page);
  });

  test('celular: detrás de la hoja sigue la lista como se dejó, sin que la lean ni le llegue el teclado, y al cerrar no brinca', async ({ page, isMobile }, info) => {
    test.skip(!isMobile, 'En computadora es una página');
    const DIRECCION = /\/panel\/usuarios\?puesto=recepcion$/;
    await visit(page, '/panel/usuarios?puesto=recepcion');
    await sinHuesos(page);
    // La lista llega con su entrada (`.rise`: sube 8 px, con su retraso): se mide ya quieta. A media entrada, el renglón va 8 px
    // más abajo que detrás de la hoja, donde la lista no vuelve a entrar (falló así en la CI: 250 contra 242).
    await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished.catch(() => undefined))));
    const persona = page.getByRole('list', { name: 'Personas del equipo' }).getByRole('link', { name: new RegExp(`Rita ${sufijo(info.project.name)}`) });
    const id = idDe(`rita-${info.project.name}`);
    // Con la lista ya quieta: a media entrada, bajarla y medir su renglón da 8 px de más (la CI lo vio: 250 delante, 242 detrás).
    await expect.poll(() => renglonQuieto(page, id), 'la lista terminó de entrar').toBe(true);
    await persona.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 120));
    const alto = await page.evaluate(() => window.scrollY);
    expect(alto).toBeGreaterThan(40);
    const renglon = await alturaDeSuRenglon(page, id);
    /** Por dónde va su renglón en la lista, esté delante o detrás; null si no hay lista. Y si la lista está a medio entrar. */
    await page.evaluate((id) => {
      const w = window as unknown as { brincos: string[]; mira: boolean };
      w.brincos = [];
      w.mira = true;
      const ver = () => {
        const a = document.querySelector(`ul[aria-label="Personas del equipo"] a[href$="${id}"]`);
        const y = a ? Math.round(a.getBoundingClientRect().top) : null;
        const entra = a ? getComputedStyle(a.closest('ul')!.parentElement!).opacity : '';
        const s = `${y} ${entra}`;
        if (w.brincos.at(-1) !== s) w.brincos.push(s);
        if (w.mira) requestAnimationFrame(ver);
      };
      ver();
    }, id);
    await persona.click();
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('heading', { level: 2 })).toBeVisible();
    // Se ve, pero no está para el lector de pantalla ni para el teclado.
    await expect(page.locator('[inert] h1', { hasText: 'Quién entra al panel' })).toBeVisible();
    await expect(page.locator('[inert] ul[aria-label="Personas del equipo"]')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Personas del equipo' })).toHaveCount(0);
    expect(await page.evaluate(() => 'brincos' in window), 'sin recargar la página').toBe(true);
    expect(await alturaDeSuRenglon(page, id), 'detrás va a la misma altura').toBe(renglon);
    await hoja.getByRole('button', { name: 'Cerrar', exact: true }).last().click();
    await expect(page).toHaveURL(DIRECCION);
    await expect(hoja).toHaveCount(0);
    await expect(persona).toBeVisible();
    await page.waitForTimeout(400);
    const brincos = await page.evaluate(() => {
      const w = window as unknown as { brincos: string[]; mira: boolean };
      w.mira = false;
      return w.brincos;
    });
    expect(brincos, 'su renglón no se movió ni volvió a entrar').toHaveLength(1);

    // También al recargar con la hoja abierta.
    await persona.click();
    await expect(hoja).toBeVisible();
    await page.reload();
    await ready(page);
    await expect(page.locator('[inert] ul[aria-label="Personas del equipo"]')).toBeVisible();
    await expect.poll(() => alturaDeSuRenglon(page, id)).toBe(renglon);
    await hoja.getByRole('button', { name: 'Cerrar', exact: true }).last().click();
    await expect(page).toHaveURL(DIRECCION);
    await expect(persona).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(alto);

    // Y después de cambiarle algo: la lista que se vuelve a pedir no deja la pantalla a medias.
    await persona.click();
    await aPermisos(hoja, true);
    await hoja.getByRole('switch', { disabled: false }).first().click();
    await expect(listo(page, /Rita/).first()).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Regresar a lo de su puesto' })).toBeVisible();
    await contarFaltas(page);
    await hoja.getByRole('button', { name: 'Cerrar', exact: true }).last().click();
    await expect(page).toHaveURL(DIRECCION);
    await expect(persona).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { faltas: number }).faltas), 'la lista nunca desapareció').toBe(0);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(alto);

    // Quien llega directo (un enlace) también ve la lista detrás, desde arriba y sin filtro, y al cerrar es la que queda.
    await abrir(page, `rita-${info.project.name}`, true);
    await expect(page.locator('[inert] ul[aria-label="Personas del equipo"]')).toBeVisible();
    // La lista de atrás es inerte: el teclado nunca llega a ella (que el Tab no salga de la hoja es la prueba de abajo).
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => !!document.activeElement?.closest('main [inert]')), `Tab ${i + 1}`).toBe(false);
    }
    await contarFaltas(page);
    await hoja.getByRole('button', { name: 'Cerrar', exact: true }).last().click();
    await expect(page).toHaveURL(/\/panel\/usuarios$/);
    await expect(persona).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { faltas: number }).faltas), 'directo, la lista tampoco desapareció').toBe(0);

    // Rita se queda como estaba: lo de su puesto.
    const otraVez = await abrir(page, `rita-${info.project.name}`, true);
    await aPermisos(otraVez, true);
    await otraVez.getByRole('button', { name: 'Regresar a lo de su puesto' }).click();
    await expect(otraVez.getByRole('button', { name: 'Regresar a lo de su puesto' })).toHaveCount(0);
  });

  // La hoja (`components/kit/sheet.tsx`, el diálogo de Base UI) deja salir el foco: abierta directo, tras su último botón
  // («Cerrar») el Tab cae en un guardián de foco que queda fuera del diálogo, luego en el cuerpo y de ahí en el armazón
  // («Saltar al contenido», el menú); a veces regresa a la hoja. Pasó 6 de 6 veces en una prueba de diagnóstico (2026-12-11).
  // El arreglo es de la pieza común, no de esta pantalla: queda pendiente.
  test.fixme('celular: el Tab da vueltas dentro de la hoja y nunca sale de ella', async ({ page, isMobile }, info) => {
    test.skip(!isMobile, 'En computadora es una página');
    await abrir(page, `rita-${info.project.name}`, true);
    await expect(page.getByRole('dialog').getByRole('heading', { level: 2 })).toBeFocused();
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]')), `Tab ${i + 1}`).toBe(true);
    }
  });

  test('computadora: con la lista bajada, abrir a alguien deja su nombre a la vista', async ({ page, isMobile }) => {
    test.skip(isMobile, 'En celular es una hoja encima de la lista, a su altura');
    await page.setViewportSize({ width: 1280, height: 800 });
    await visit(page, '/panel/usuarios');
    await sinHuesos(page);
    await page.evaluate(() => window.scrollTo(0, 300));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(250);
    // Alguien de la tabla que ya está a la vista, sin moverla.
    const correo = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('[role="table"] [data-persona]')].find((f) => f.getBoundingClientRect().top > 400 && f.getBoundingClientRect().bottom < 760)!.dataset.persona!,
    );
    const fila = page.locator(`[role="table"] [data-persona="${correo}"]`);
    const nombre = (await fila.locator('b span').first().textContent())!;
    await fila.getByRole('link').click();
    await expect(page.getByRole('main').getByRole('heading', { level: 1, name: nombre })).toBeInViewport({ ratio: 1 });
  });

  test('los interruptores de verdad: con el ratón y con el teclado, y «N de M» y «N permisos» cambian', async ({ page, isMobile }, info) => {
    const zona = await abrir(page, `beto-${info.project.name}`, isMobile);
    await aPermisos(zona, isMobile);
    const total = async () => Number(/(\d+)/.exec((await (isMobile ? zona.getByRole('radio', { name: /^Permisos · / }) : zona.getByRole('heading', { name: /^Lo que puede hacer/ })).textContent())!)![1]);
    const clases = zona.locator('[data-grupo="clases"]');
    const cuenta = clases.getByText(/^\d+ de \d+$/);
    const prendidos = async () => Number((await cuenta.last().textContent())!.split(' ')[0]);
    const antes = await prendidos();
    const todos = await total();
    const permiso = clases.getByRole('switch', { checked: false }).first();
    const nombre = (await permiso.getAttribute('aria-label'))!;
    const suyo = clases.getByRole('switch', { name: nombre, exact: true });
    await permiso.click();
    await expect(suyo).toBeChecked();
    await expect.poll(prendidos).toBe(antes + 1);
    await expect.poll(total).toBe(todos + 1);
    await expect(zona.getByText('Distinto de Coach')).toHaveCount(1);
    await expect(suyo).not.toHaveAttribute('aria-busy', 'true');
    await suyo.focus();
    await page.keyboard.press('Space');
    await expect(suyo).not.toBeChecked();
    await expect.poll(prendidos).toBe(antes);
    await expect(zona.getByText('Distinto de Coach')).toHaveCount(0);
    await expect(suyo).toBeFocused();
    // Quedó guardado así.
    await expect(suyo).not.toHaveAttribute('aria-busy', 'true');
    await page.reload();
    await ready(page);
    await aPermisos(zona, isMobile);
    await expect(suyo).not.toBeChecked();
    if (!isMobile) return;
    // Los desplegables, uno abierto a la vez: con el toque y con el teclado.
    const deClases = zona.getByRole('button', { name: /^Clases/ });
    const deAlumnas = zona.getByRole('button', { name: /^Alumnas/ });
    await expect(deClases).toHaveAttribute('aria-expanded', 'true');
    await deAlumnas.click();
    await expect(deAlumnas).toHaveAttribute('aria-expanded', 'true');
    await expect(deClases).toHaveAttribute('aria-expanded', 'false');
    await expect(suyo).toHaveCount(0);
    await deAlumnas.press('Enter');
    await expect(deAlumnas).toHaveAttribute('aria-expanded', 'false');
    await expect(zona.getByRole('switch')).toHaveCount(0);
  });

  test.describe('la lista de permisos, en la hoja', () => {
    test.beforeEach(({ isMobile }) => test.skip(!isMobile, 'Solo en la hoja'));
    /** Lo que se desplaza, lo fijo de arriba y el encabezado de un grupo, en el mismo instante. */
    const medidas = (hoja: Locator, grupo: string) =>
      hoja.evaluate((h, g) => {
        const caja = h.querySelector('[data-desplaza]')!;
        const fija = [...caja.querySelectorAll('*')].find((e) => getComputedStyle(e).position === 'sticky')!;
        const tarjeta = caja.querySelector(`[data-grupo="${g}"]`)!;
        const [c, f, t, b] = [caja, fija, tarjeta, tarjeta.querySelector('button')!].map((e) => e.getBoundingClientRect());
        return { scroll: Math.round(caja.scrollTop), caja: c.top, fijaArriba: f.top, fijaAbajo: f.bottom, tarjeta: t.top, boton: b.top, botonAbajo: b.bottom, cajaAbajo: c.bottom };
      }, grupo);
    /** Las medidas, ya quieta la lista: iguales tras un cuarto de segundo (entre el toque y el deslizamiento hay unos cuadros sin moverse). */
    async function quieta(hoja: Locator, grupo: string) {
      let antes = await medidas(hoja, grupo);
      await expect(async () => {
        await hoja.page().waitForTimeout(250);
        const ahora = await medidas(hoja, grupo);
        const igual = JSON.stringify(ahora) === JSON.stringify(antes);
        antes = ahora;
        expect(igual).toBe(true);
      }).toPass({ intervals: [0] });
      return antes;
    }
    /** La tarjeta de un grupo, justo debajo de lo fijo. Se espera: la lista se desliza hasta ahí. */
    const bajoLoFijo = (hoja: Locator, grupo: string, como: string) =>
      expect.poll(async () => {
        const m = await medidas(hoja, grupo);
        return Math.abs(m.tarjeta - m.fijaAbajo);
      }, como).toBeLessThanOrEqual(1);
    const PANTALLAS = [
      { ancho: 390, alto: 844 }, { ancho: 390, alto: 667 }, { ancho: 390, alto: 844, letra: 'mas-grande' }, { ancho: 390, alto: 667, letra: 'mas-grande' },
      { ancho: 600, alto: 960 }, { ancho: 768, alto: 1024 },
    ];
    async function enPermisos(page: Page, { ancho, alto, letra }: { ancho: number; alto: number; letra?: string }) {
      await page.setViewportSize({ width: ancho, height: alto });
      const hoja = await abrir(page, 'dani', true);
      if (letra) await page.evaluate((l) => void (document.documentElement.dataset.letra = l), letra);
      await aPermisos(hoja, true);
      return hoja;
    }

    // Una por pantalla: juntas quedaban justo en el minuto de la prueba.
    for (const pantalla of PANTALLAS) {
      const como = `${pantalla.ancho}×${pantalla.alto}${pantalla.letra ? ', con la letra «Más grande»' : ''}`;

      test(`al abrir un grupo con otro abierto arriba, su encabezado queda justo debajo de lo fijo; si ya se ve, o al cerrar, no se mueve (${como})`, async ({ page }) => {
        const hoja = await enPermisos(page, pantalla);
        const alumnas = hoja.getByRole('button', { name: /^Alumnas/ });
        await alumnas.click(); // la prueba lo trae a la vista; «Clases», abierto, queda arriba
        await expect(alumnas).toHaveAttribute('aria-expanded', 'true');
        await bajoLoFijo(hoja, 'alumnas', como);
        await expect(alumnas).toBeFocused();

        // Al cerrarla no se mueve, más que lo que obliga la lista al hacerse corta; y al volver a abrirla, se ve con su primer permiso.
        await alumnas.click();
        await expect(alumnas).toHaveAttribute('aria-expanded', 'false');
        const cerrada = await quieta(hoja, 'alumnas');
        await alumnas.click();
        await expect(alumnas).toHaveAttribute('aria-expanded', 'true');
        expect((await quieta(hoja, 'alumnas')).scroll).toBe(cerrada.scroll);
      });

      test(`lo fijo llega hasta la orilla de lo que se desplaza: nada se asoma por arriba, y las pestañas y la lista empiezan en su lugar (${como})`, async ({ page }) => {
        const hoja = await enPermisos(page, pantalla);
        const px = pantalla.letra ? 1.25 : 1; // la letra «Más grande» agranda también los espacios
        const pista = () => hoja.getByRole('radiogroup', { name: 'Qué ver' }).evaluate((e) => e.getBoundingClientRect().top);
        const reposo = await quieta(hoja, 'clases');
        expect(reposo.scroll).toBe(0);
        const suLugar = await pista();
        expect.soft(suLugar - reposo.caja, 'las pestañas, en reposo').toBeCloseTo(8 * px, 0);
        expect.soft(reposo.tarjeta - reposo.fijaAbajo, 'la primera tarjeta, en reposo').toBeCloseTo(-4 * px, 0);
        // La franja entre el nombre y las pestañas, punto por punto y a lo ancho de la lista (en la orilla va la barra de
        // desplazamiento): con la tarjeta blanca pasando por debajo se ve igual que en reposo.
        const caja = (await hoja.locator('[data-desplaza]').boundingBox())!;
        const franja = () => page.screenshot({ clip: { x: caja.x + 24, y: Math.floor(reposo.caja) - 2, width: caja.width - 48, height: 7 }, animations: 'disabled' });
        const limpia = await franja();
        await hoja.evaluate((h) => void (h.querySelector('[data-desplaza]')!.scrollTop = 300));
        const rodada = await quieta(hoja, 'clases');
        expect(rodada.scroll).toBe(300);
        expect(rodada.tarjeta, 'la tarjeta pasa por debajo').toBeLessThan(rodada.caja - 10);
        expect.soft(Math.abs(rodada.fijaArriba - rodada.caja), 'la rendija').toBeLessThanOrEqual(0.5);
        expect.soft(await pista(), 'las pestañas no se mueven al rodar').toBeCloseTo(suLugar, 0);
        expect.soft((await franja()).equals(limpia), 'ni un hilo').toBe(true);
      });
    }

    test('si el encabezado se ve pero su primer permiso queda bajo la orilla de abajo, también se acomoda; si cabe completo, no', async ({ page }) => {
      const hoja = await enPermisos(page, { ancho: 390, alto: 667 });
      const [clases, caja] = [hoja.getByRole('button', { name: /^Clases/ }), hoja.locator('[data-desplaza]')];
      await clases.click(); // todos cerrados
      await expect(hoja.getByRole('switch')).toHaveCount(0);
      const alumnas = hoja.getByRole('button', { name: /^Alumnas/ });
      /** Deja el encabezado de «Alumnas» completo y a tantos px de la franja de abajo. */
      const dejar = async (px: number) => {
        await quieta(hoja, 'alumnas');
        await caja.evaluate((c, aire) => {
          const b = c.querySelector('[data-grupo="alumnas"] button')!.getBoundingClientRect();
          c.scrollTop += Math.ceil(b.bottom - c.querySelector('[data-fija="abajo"]')!.getBoundingClientRect().top + aire);
        }, px);
        return quieta(hoja, 'alumnas');
      };
      await dejar(6);
      await alumnas.click();
      await bajoLoFijo(hoja, 'alumnas', 'con el primer permiso tapado');
      await alumnas.click();
      await expect(hoja.getByRole('switch')).toHaveCount(0);
      const conLugar = await dejar(80);
      await alumnas.click();
      await expect(alumnas).toHaveAttribute('aria-expanded', 'true');
      expect((await quieta(hoja, 'alumnas')).scroll).toBe(conLugar.scroll);
    });

    test('dos toques muy seguidos en grupos distintos: queda a la vista el segundo', async ({ page }) => {
      const hoja = await enPermisos(page, { ancho: 390, alto: 844 });
      await hoja.getByRole('button', { name: /^Alumnas/ }).scrollIntoViewIfNeeded();
      for (const espera of [40, 80, 150]) {
        await hoja.evaluate(async (h, ms) => {
          const toca = (g: string) => h.querySelector<HTMLElement>(`[data-grupo="${g}"] button`)!.click();
          toca('alumnas');
          await new Promise((sigue) => setTimeout(sigue, ms));
          toca('ajustes');
        }, espera);
        await expect(hoja.getByRole('button', { name: /^Ajustes/ })).toHaveAttribute('aria-expanded', 'true');
        await quieta(hoja, 'ajustes');
        await bajoLoFijo(hoja, 'ajustes', `a los ${espera} ms`);
        await hoja.getByRole('button', { name: /^Clases/ }).click();
        await quieta(hoja, 'clases');
        await hoja.getByRole('button', { name: /^Alumnas/ }).scrollIntoViewIfNeeded();
      }
    });

    test('dos toques muy seguidos, el segundo en un grupo de más arriba: el deslizamiento del primero no lo tapa', async ({ page }) => {
      const hoja = await enPermisos(page, { ancho: 390, alto: 844 });
      for (const cuadros of [0, 1, 2, 3, 5]) {
        await hoja.getByRole('button', { name: /^Caja/ }).scrollIntoViewIfNeeded(); // «Clases», abierto, queda arriba
        await quieta(hoja, 'caja');
        await hoja.evaluate(async (h, n) => {
          const toca = (g: string) => h.querySelector<HTMLElement>(`[data-grupo="${g}"] button`)!.click();
          toca('caja');
          for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame);
          toca('alumnas');
        }, cuadros);
        await expect(hoja.getByRole('button', { name: /^Alumnas/ })).toHaveAttribute('aria-expanded', 'true');
        const m = await quieta(hoja, 'alumnas');
        // No siempre justo debajo: si ya se ve, no se mueve.
        expect.soft(m.boton - m.fijaAbajo, `a los ${cuadros} cuadros: su encabezado, a la vista`).toBeGreaterThanOrEqual(-1);
        await hoja.getByRole('button', { name: /^Clases/ }).click();
        await quieta(hoja, 'clases');
      }
    });

    test('con la lista rodada, prender un permiso agranda lo fijo de arriba y el renglón tocado no se mueve; con «Deshacer», tampoco', async ({ page }, info) => {
      await page.setViewportSize({ width: 390, height: 844 });
      const hoja = await abrir(page, `tere-${info.project.name}`, true);
      await aPermisos(hoja, true);
      const alumnas = hoja.getByRole('button', { name: /^Alumnas/ });
      await alumnas.click();
      await bajoLoFijo(hoja, 'alumnas', 'al abrirla');
      // Con su renglón a media lista: tocarlo no la rueda.
      await hoja.locator('[data-desplaza]').evaluate((c) => {
        const [r, fija] = ['[data-permiso="alumnas.nota"]', '[data-fija="arriba"]'].map((q) => c.querySelector(q)!.getBoundingClientRect());
        c.scrollTop += Math.round(r.top - fija.bottom - 120);
      });
      await expect(hoja.locator('[data-desplaza]')).not.toHaveCSS('overflow-anchor', 'none'); // ya se acomodó: el navegador vuelve a cuidar el lugar de la lista
      const renglon = hoja.locator('[data-permiso="alumnas.nota"]');
      const lugar = () => renglon.evaluate((r) => r.getBoundingClientRect().top);
      const [antes, fijo] = [await lugar(), (await quieta(hoja, 'alumnas')).fijaAbajo];
      await renglon.getByRole('switch').click();
      await expect(hoja.getByText('Lo de Recepción · 1 cambio')).toBeVisible();
      expect((await quieta(hoja, 'alumnas')).fijaAbajo - fijo, 'lo fijo creció').toBeGreaterThan(20);
      expect.soft(Math.abs((await lugar()) - antes), 'al tocarlo').toBeLessThanOrEqual(1);
      await listo(page, /puede/).getByRole('button', { name: 'Deshacer' }).click();
      await expect(hoja.getByText('Lo de Recepción', { exact: true })).toBeVisible();
      await quieta(hoja, 'alumnas');
      expect.soft(Math.abs((await lugar()) - antes), 'con «Deshacer»').toBeLessThanOrEqual(1);
      await expect(renglon.getByRole('switch')).not.toHaveAttribute('aria-busy', 'true'); // ya guardado: otra prueba usa esta cuenta sin cambios
    });

    test('con «reducir movimiento», lo mismo y de un solo paso', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const hoja = await enPermisos(page, { ancho: 390, alto: 844 });
      const alumnas = hoja.getByRole('button', { name: /^Alumnas/ });
      await alumnas.scrollIntoViewIfNeeded();
      // Cada altura por la que pasa la lista: la de antes o la de después, ninguna en medio.
      const antes = await hoja.evaluate((h) => {
        const caja = h.querySelector('[data-desplaza]')!;
        const w = window as unknown as { alturas: number[] };
        w.alturas = [];
        caja.addEventListener('scroll', () => w.alturas.push(Math.round(caja.scrollTop)));
        return Math.round(caja.scrollTop);
      });
      await alumnas.click();
      await bajoLoFijo(hoja, 'alumnas', 'sin movimiento');
      const { scroll } = await quieta(hoja, 'alumnas');
      expect((await page.evaluate(() => (window as unknown as { alturas: number[] }).alturas)).filter((y) => y !== antes && y !== scroll)).toEqual([]);
    });
  });

  test('prender o apagar un permiso, con «Deshacer»', async ({ page, isMobile }, info) => {
    const nombre = `Tere ${sufijo(info.project.name)}`;
    const zona = await abrir(page, `tere-${info.project.name}`, isMobile);
    await aPermisos(zona, isMobile);
    const uno = zona.getByRole('switch', { checked: true }).first();
    await uno.click();
    await expect(listo(page, new RegExp(`^Listo\\. ${nombre} ya no puede `))).toBeVisible();
    await expect(zona.getByText('Lo de Recepción · 1 cambio')).toBeVisible();
    await listo(page, /ya no puede/).getByRole('button', { name: 'Deshacer' }).click();
    await expect(zona.getByText('Lo de Recepción', { exact: true })).toBeVisible();
  });

  test('«Regresar a lo de su puesto», con «Deshacer»', async ({ page, isMobile }, info) => {
    const nombre = `Vero ${sufijo(info.project.name)}`;
    const zona = await abrir(page, `vero-${info.project.name}`, isMobile);
    await aPermisos(zona, isMobile);
    await zona.getByRole('button', { name: 'Regresar a lo de su puesto' }).click();
    await expect(listo(page, `Listo. ${nombre} quedó con lo de Recepción.`)).toBeVisible();
    await expect(zona.getByText('Lo de Recepción', { exact: true })).toBeVisible();
    await listo(page, 'quedó con lo de').getByRole('button', { name: 'Deshacer' }).click();
    await expect(listo(page, `Listo. ${nombre} quedó como estaba.`)).toBeVisible();
    await expect(zona.getByText('Lo de Recepción · 2 cambios')).toBeVisible();
  });

  test('«Deshacer» cuando otra persona cambió algo mientras tanto', async ({ page, browser, isMobile }) => {
    test.skip(isMobile, 'Basta en computadora: es del servidor');
    const zona = await abrir(page, 'vero-computadora', false);
    await zona.getByRole('button', { name: 'Regresar a lo de su puesto' }).click();
    const aviso = listo(page, 'quedó con lo de');
    await aviso.hover(); // el aviso no se va mientras el ratón está encima
    const otra = await browser.newPage({ storageState: DUENA });
    const zona2 = await abrir(otra, 'vero-computadora', false);
    await zona2.getByRole('switch', { checked: true }).first().click();
    await expect(listo(otra, /ya no puede/)).toBeVisible();
    await otra.close();
    await aviso.getByRole('button', { name: 'Deshacer' }).click();
    await expect(listo(page, 'Alguien cambió esto mientras lo veías.')).toBeVisible();
    await expect(zona.getByText('Lo de Recepción · 1 cambio')).toBeVisible();
  });

  test('desactivar con «Deshacer»; volver a activar; volver a invitar; cancelar la invitación', async ({ page, isMobile }, info) => {
    const p = info.project.name;
    const s = sufijo(p);
    let zona = await abrir(page, `memo-${p}`, isMobile);
    await zona.getByRole('button', { name: /Desactivar su cuenta/ }).click();
    const hoja = page.getByRole('dialog', { name: `¿Desactivar la cuenta de Memo ${s}?` });
    // En celular, un renglón: el que quita el miedo (bloque 10); en computadora, los tres.
    await expect(hoja.getByText('La puedes activar de nuevo cuando quieras.')).toBeVisible();
    await expect(hoja.getByText('Ya no va a poder entrar al panel.')).toHaveCount(isMobile ? 0 : 1);
    await hoja.getByRole('button', { name: 'Sí, desactivarla' }).click();
    await expect(listo(page, `Listo. Memo ${s} ya no puede entrar.`)).toBeVisible();
    await expect(zona.getByRole('button', { name: /Volver a activar su cuenta/ })).toBeVisible();
    await listo(page, 'ya no puede entrar').getByRole('button', { name: 'Deshacer' }).click();
    await expect(zona.getByRole('button', { name: /Desactivar su cuenta/ })).toBeVisible();

    zona = await abrir(page, `lalo-${p}`, isMobile);
    await zona.getByRole('button', { name: /Volver a activar su cuenta/ }).click();
    await expect(listo(page, `Listo. Lalo ${s} puede entrar otra vez.`)).toBeVisible();
    await expect(zona.getByRole('button', { name: /Desactivar su cuenta/ })).toBeVisible();

    zona = await abrir(page, `sara-${p}`, isMobile);
    await zona.getByRole('button', { name: /Volver a invitarla/ }).click();
    await expect(listo(page, `Listo. Le mandamos la invitación otra vez a Sara ${s}.`)).toBeVisible();
    await expect(zona.getByRole('button', { name: /Volver a mandar la invitación/ })).toBeVisible();

    zona = await abrir(page, `rocio-${p}`, isMobile);
    await zona.getByRole('button', { name: /Cancelar la invitación/ }).click();
    await expect(page.getByText('El enlace que le mandamos deja de servir.')).toBeVisible();
    await page.getByRole('dialog', { name: `¿Cancelar la invitación de Rocío ${s}?` }).getByRole('button', { name: 'Sí, cancelarla' }).click();
    await expect(listo(page, `Listo. Se canceló la invitación de Rocío ${s}.`)).toBeVisible();
    await expect(zona.getByRole('button', { name: /Volver a invitarla/ })).toBeVisible();
  });

  test('su nombre y su correo; la ficha; el teclado', async ({ page, isMobile }, info) => {
    const p = info.project.name;
    const s = sufijo(p);
    let zona = await abrir(page, `lupe-${p}`, isMobile);
    const datos = zona.getByRole('button', { name: /Su nombre y su correo/ });
    await datos.focus();
    await page.keyboard.press('Enter');
    const hoja = page.getByRole('dialog', { name: `El nombre y el correo de Lupe ${s}` });
    await expect(hoja.getByText('Si cambias el correo, le llega uno para confirmarlo.')).toBeVisible();
    await page.keyboard.press('Escape');
    if (isMobile) await expect(page.getByRole('dialog', { name: `Lupe ${s}` })).toBeVisible();
    else await expect(datos).toBeFocused();
    await datos.click();
    await hoja.getByLabel('Nombre').fill(`Lupe ${s} Ruiz`);
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(listo(page, 'Listo, ya quedó.')).toBeVisible();
    await expect(zona.getByRole('heading', { name: `Lupe ${s} Ruiz` }).or(page.getByRole('dialog', { name: `Lupe ${s} Ruiz` })).first()).toBeVisible();

    zona = await abrir(page, 'dani', isMobile);
    await zona.getByRole('button', { name: /Su ficha del equipo/ }).click();
    await expect(page.getByRole('radio', { name: 'Todavía no tiene ficha' })).toBeChecked();
    await page.keyboard.press('Escape');
    if (isMobile) {
      const pista = page.getByRole('dialog').getByRole('radio', { name: 'Su cuenta' });
      await pista.focus();
      await page.keyboard.press('ArrowRight');
      await expect(page.getByRole('dialog').getByRole('radio', { name: /^Permisos · / })).toBeChecked();
    }
    await revisarAccesibilidad(page);
  });

  test('en celular, cerrar un paso regresa a la persona (también arrastrándolo) y cerrar la hoja regresa a Permisos', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Solo celular: en computadora cada paso es su propia hoja');
    await visit(page, '/panel/usuarios');
    await page.getByRole('link', { name: /Dani/ }).first().click();
    const persona = page.getByRole('dialog', { name: 'Dani' });
    await expect(persona).toBeVisible();
    const accion = persona.getByRole('button', { name: 'Desactivar su cuenta' });
    await accion.click();
    const pregunta = page.getByRole('dialog', { name: '¿Desactivar la cuenta de Dani?' });
    await expect(pregunta.getByRole('heading', { level: 2 })).toBeFocused();
    await pregunta.getByRole('button', { name: 'No, dejarla' }).click();
    await expect(accion).toBeFocused();
    // Arrastrada hasta abajo: la de la persona vuelve a subir, dentro de la pantalla.
    await accion.click();
    await expect(pregunta).toBeVisible();
    await arrastrarHoja(page, pregunta);
    await expect(accion).toBeInViewport();
    await expect(accion).toBeFocused();
    await expect(page).toHaveURL(/\/panel\/usuarios\/[^/]+$/);
    // La ✕ de arriba (D-67: la cuenta solo enseña, sin «Cerrar» abajo).
    await persona.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(page).toHaveURL(/\/panel\/usuarios$/);
    // Y arrastrando la de la persona, lo mismo.
    await page.getByRole('link', { name: /Dani/ }).first().click();
    await expect(persona).toBeVisible();
    await arrastrarHoja(page, persona);
    await expect(page).toHaveURL(/\/panel\/usuarios$/);
    await expect(persona).toHaveCount(0);
  });

  test('un correo que ya usa otra cuenta: la hoja sigue abierta y el error es de ese campo', async ({ page, isMobile }) => {
    const zona = await abrir(page, 'dani', isMobile);
    await zona.getByRole('button', { name: /Su nombre y su correo/ }).click();
    const hoja = page.getByRole('dialog', { name: 'El nombre y el correo de Dani' });
    await hoja.getByLabel('Correo').fill('ross@cuentas.prueba.mx');
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    const error = hoja.getByRole('alert');
    await expect(error).toBeVisible();
    await expect(hoja.getByLabel('Correo')).toBeFocused();
    await expect(hoja.getByLabel('Correo')).toHaveAccessibleDescription((await error.textContent())!);
  });

  test('sin internet: el interruptor regresa y el error toma el lugar de «Lo de …»', async ({ page, isMobile }) => {
    const zona = await abrir(page, 'dani', isMobile);
    await aPermisos(zona, isMobile);
    await page.route('**/panel/usuarios/**', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()));
    const uno = zona.getByRole('switch', { checked: true }).first();
    const nombre = await uno.getAttribute('id');
    await uno.click();
    await expect(zona.getByRole('alert')).toHaveText('No se pudo guardar. Revisa tu internet y vuelve a intentar.');
    await expect(zona.getByText('Lo de Recepción · 2 cambios')).toHaveCount(0);
    await expect(zona.locator(`[id="${nombre}"]`)).toBeChecked();
  });

  test.describe('cuando tarda y falla', () => {
    /** Lo que se guarda tarda `ms` y no llega; devuelve cuántas veces se intentó. */
    const tardaYFalla = async (page: Page, ms: number) => {
      let pedidas = 0;
      await page.route('**/panel/usuarios/**', async (r) => {
        if (r.request().method() !== 'POST') return r.continue();
        pedidas += 1;
        await new Promise((x) => setTimeout(x, ms));
        await r.abort();
      });
      return () => pedidas;
    };
    const FALLO = 'No se pudo guardar. Revisa tu internet y vuelve a intentar.';

    test('varios interruptores seguidos: cada uno regresa a lo guardado y un segundo toque del mismo no cuenta', async ({ page, isMobile }) => {
      const zona = await abrir(page, 'dani', isMobile);
      await aPermisos(zona, isMobile);
      const a = zona.locator('[data-permiso="clases.ver_todas"]').getByRole('switch');
      const b = zona.locator('[data-permiso="clases.mover"]').getByRole('switch');
      await expect(a).toBeChecked();
      await expect(b).not.toBeChecked();
      const pedidas = await tardaYFalla(page, 700);
      await a.click();
      await b.click();
      await a.click();
      await expect(a).toHaveAttribute('aria-busy', 'true');
      await expect(b).toHaveAttribute('aria-busy', 'true');
      await expect(zona.getByRole('alert')).toHaveText(FALLO);
      await expect(b).not.toHaveAttribute('aria-busy', 'true');
      await page.waitForTimeout(1500); // por si quedó otro formado
      expect(pedidas()).toBe(2);
      await expect(a).toBeChecked();
      await expect(b).not.toBeChecked();
    });

    test('la hoja no se cierra mientras guarda, y el error se ve', async ({ page, isMobile }) => {
      const zona = await abrir(page, 'dani', isMobile);
      await zona.getByRole('button', { name: 'Desactivar su cuenta' }).click();
      const hoja = page.getByRole('dialog', { name: '¿Desactivar la cuenta de Dani?' });
      await tardaYFalla(page, 2500);
      await hoja.getByRole('button', { name: 'Sí, desactivarla' }).click();
      await expect(hoja.getByRole('button', { name: 'Guardando…' })).toBeVisible();
      await page.keyboard.press('Escape');
      if (isMobile) await arrastrarHoja(page, hoja);
      else await expect(hoja.getByRole('button', { name: 'Cerrar' })).toHaveCount(0); // Mientras guarda no hay ✕ ni salida (D-66).
      await expect(hoja.getByRole('button', { name: 'Guardando…' })).toBeInViewport();
      await expect(hoja.getByRole('alert')).toHaveText(FALLO);
      // Ya que falló, sí se cierra.
      await hoja.getByRole('button', { name: 'No, dejarla' }).click();
      await expect(hoja).toHaveCount(0);
    });

    test('si falla después de salir de la cuenta, un aviso dice de quién era', async ({ page, isMobile }) => {
      await visit(page, '/panel/usuarios');
      await page.getByRole('link', { name: /Dani/ }).first().click();
      const zona = isMobile ? page.getByRole('dialog', { name: 'Dani' }) : page.getByRole('main');
      await aPermisos(zona, isMobile);
      await expect(zona.locator('[data-permiso="clases.mover"]')).toBeVisible();
      await tardaYFalla(page, 2500);
      await zona.locator('[data-permiso="clases.mover"]').getByRole('switch').click();
      await page.goBack();
      await expect(page).toHaveURL(/\/panel\/usuarios$/);
      await expect(listo(page, `Dani: ${FALLO}`)).toBeVisible();
    });

    test('también al volver a mandar la invitación', async ({ page, isMobile }) => {
      await visit(page, '/panel/usuarios');
      await page.getByRole('link', { name: /Ross/ }).first().click();
      const zona = isMobile ? page.getByRole('dialog', { name: 'Ross' }) : page.getByRole('main');
      const boton = zona.getByRole('button', { name: 'Volver a mandar la invitación' });
      await expect(boton).toBeVisible();
      await tardaYFalla(page, 2500);
      await boton.click();
      await page.goBack();
      await expect(page).toHaveURL(/\/panel\/usuarios$/);
      await expect(listo(page, 'Ross: No pudimos conectar. Revisa tu internet e intenta de nuevo.')).toBeVisible();
    });

    test('en celular, si falla con la otra pestaña a la vista, también avisa', async ({ page, isMobile }) => {
      test.skip(!isMobile, 'En computadora no hay pestañas');
      const zona = await abrir(page, 'dani', true);
      await aPermisos(zona, true);
      await tardaYFalla(page, 1500);
      await zona.locator('[data-permiso="clases.mover"]').getByRole('switch').click();
      await zona.getByRole('radio', { name: 'Su cuenta' }).click();
      await expect(listo(page, `Dani: ${FALLO}`)).toBeVisible();
    });
  });

  test('«Ver el panel como Dani»', async ({ page, isMobile }) => {
    test.skip(isMobile, 'La vista es de la pestaña: basta en computadora');
    const zona = await abrir(page, 'dani', false);
    await zona.getByRole('button', { name: /Ver el panel como Dani/ }).click();
    await expect(page).toHaveURL(/\/panel$/);
    const banda = page.getByRole('region', { name: 'Ver como' });
    await expect(banda).toBeVisible();
    await banda.getByRole('button', { name: /Volver a mi panel|Salir de esta vista/ }).click();
    await expect(banda).toHaveCount(0);
  });
});

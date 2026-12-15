import { expect, test, type Page, type Route } from '@playwright/test';
import { COACH, DUENA, revisarAccesibilidad, visit } from './helpers';

/*
 * Ajustes › Textos legales (plan de Ajustes, C6). No guarda los Términos (la base es compartida: un cambio de fondo les
 * pide aceptarlos a todas las alumnas de las otras pruebas, y una corrección cambia su «Última actualización»); guardar de
 * verdad lo prueba la ida y vuelta, al final de todo. Lo que se manda a guardar se cambia en el camino cuando hace falta
 * (`sinGuardar`): el servidor contesta «sin cambio». Los tres textos abren (bloque 14, parte D).
 */

const ACCION = (r: { method(): string; headers(): Record<string, string> }) => r.method() === 'POST' && !!r.headers()['next-action'];
const pc = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;
const CANCELACION = '/panel/ajustes/textos/terminos?parte=Pol%C3%ADtica%20de%20Cancelaci%C3%B3n';

/** Lo que se manda a guardar vuelve al texto de antes (`de` → `a`); con `marcaMala`, la primera vez como si alguien más hubiera guardado. */
async function sinGuardar(page: Page, de: string, a: string, marcaMala = false) {
  let primera = marcaMala;
  await page.route('**/panel/ajustes/textos/**', async (route) => {
    const cuerpo = route.request().postData() ?? '';
    if (!ACCION(route.request()) || !cuerpo.includes('"documento"')) return route.fallback();
    let nuevo = cuerpo.split(de).join(a);
    if (primera) {
      primera = false;
      nuevo = nuevo.replace(/"marca":"[^"]+"/, '"marca":"otra"');
    }
    await route.continue({ postData: nuevo });
  });
}

/** Escribe un renglón más al final de la caja. */
async function agregarRenglon(page: Page, renglon: string) {
  const caja = page.getByRole('textbox', { name: 'Texto', exact: true });
  await caja.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.press('Enter');
  await page.keyboard.type(renglon);
}

test.describe('Textos legales', () => {
  test.use({ storageState: DUENA });

  test('la lista: tres textos que abren, el permiso de salud provisional y dónde se leen', async ({ page }) => {
    await visit(page, '/panel/ajustes/textos');
    await expect(page.getByRole('heading', { level: 1, name: 'Textos legales' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Términos y condiciones.*secciones · 31 de octubre de 2026/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Aviso de privacidad.*secciones · 5 de diciembre de 2026/ })).toBeVisible();
    // «Una frase», sin fecha, hasta el primer cambio de fondo.
    await expect(page.getByRole('link', { name: /Permiso de salud\s*Una frase\s*Falta que lo revise un abogado/ })).toBeVisible();
    await expect(page.getByText('Se leen en la app y en lumapilates.mx')).toBeVisible();
    // Las tres del mismo alto; en computadora, en un renglón.
    const cajas = await page.getByRole('link', { name: /Términos|Aviso|Permiso/ }).evaluateAll((ls) => ls.map((l) => l.getBoundingClientRect()).map((r) => [Math.round(r.top), Math.round(r.height)]));
    expect(cajas).toHaveLength(3);
    if (pc(page)) expect(new Set(cajas.map((c) => c.join(','))).size).toBe(1);
    await revisarAccesibilidad(page);
    await page.getByRole('link', { name: /Aviso de privacidad/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Aviso de privacidad' })).toBeVisible();
  });

  test('el Aviso de privacidad abre en la Introducción, que no lleva título', async ({ page }) => {
    await visit(page, '/panel/ajustes/textos/privacidad');
    const intro = page.getByRole('button', { name: /Introducción/ });
    await expect(intro).toBeVisible();
    if (!pc(page)) await intro.click();
    else await expect(intro).toHaveAttribute('aria-current', 'true');
    await expect(page.getByRole('textbox', { name: 'Texto', exact: true })).toContainText('En LÜMA Pilates, respetamos tu privacidad');
    await expect(page.getByLabel('Título de la sección')).toHaveCount(0);
    if (!pc(page)) await expect(page.getByText('Privacidad · introducción')).toBeVisible();
  });

  test('el Permiso de salud: un solo texto y su hoja', async ({ page }) => {
    await visit(page, '/panel/ajustes/textos/salud');
    await expect(page.getByRole('heading', { level: 1, name: 'Permiso de salud' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Secciones' })).toHaveCount(0);
    await expect(page.getByLabel('Título de la sección')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
    await agregarRenglon(page, 'Otra frase.');
    await page.getByRole('button', { name: 'Guardar los cambios' }).click();
    const hoja = page.getByRole('dialog', { name: '¿Qué tanto cambió?' });
    await expect(hoja.getByText('No se le avisa a nadie')).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Guardar sin pedirles nada' })).toBeVisible();
    await hoja.getByRole('radio', { name: /Es un cambio de fondo/ }).click();
    await expect(hoja.getByText('Les llega un aviso en su app')).toBeVisible();
    await expect(hoja.getByText(/alumna/)).toHaveCount(0);
    await expect(hoja.getByRole('button', { name: 'Guardar y avisarles' })).toBeVisible();
    await revisarAccesibilidad(page);
    // Sin «Regresar al texto»: la ✕ arriba es la salida (D-69; crítica 1, 2026-12-15).
    await expect(hoja.getByRole('button', { name: 'Regresar al texto' })).toHaveCount(0);
    await hoja.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(hoja).toBeHidden();
  });

  test('guardado de verdad: tras el «Listo», «Cambia algo primero» apagado con lo guardado', async ({ page }) => {
    // El Permiso de salud con «Solo corregí algo»: no cambia su versión ni avisa a nadie, y al final queda como estaba.
    await visit(page, '/panel/ajustes/textos/salud');
    const caja = page.getByRole('textbox', { name: 'Texto', exact: true });
    const original = 'Acepto que LÜMA guarde estos datos para cuidarme en clase.';
    await expect(caja).toHaveText(original, { useInnerText: true });
    const guardar = async (listo: string) => {
      await page.getByRole('button', { name: 'Guardar los cambios' }).click();
      await page.getByRole('dialog', { name: '¿Qué tanto cambió?' }).getByRole('button', { name: 'Guardar sin pedirles nada' }).click();
      await expect(page.getByText(listo)).toBeVisible();
      await expect(page.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
    };
    await caja.click();
    await page.keyboard.press('Control+End');
    await page.keyboard.type(' Gracias.');
    await guardar('Listo. El Permiso de salud ya está al día.');
    await expect(caja).toHaveText(`${original} Gracias.`, { useInnerText: true });
    await caja.click();
    await page.keyboard.press('Control+End');
    for (let i = 0; i < ' Gracias.'.length; i++) await page.keyboard.press('Backspace');
    await guardar('Listo. El Permiso de salud ya está al día.');
    await expect(caja).toHaveText(original, { useInnerText: true });
  });

  test('Términos: secciones, el editor, «Cambia algo primero» y la hoja con ✕ (D-69)', async ({ page }) => {
    await visit(page, '/panel/ajustes/textos/terminos');
    // La Introducción, primer renglón, sin número.
    await expect(page.getByRole('button', { name: /Introducción/ })).toHaveCount(1);
    // Cada renglón mide 50 con su línea adentro (`.b3-s`, p3-linea.css:205-206).
    const alto = await page.getByRole('button', { name: /Política de Cancelación/ }).evaluate((b) => [b.getBoundingClientRect().height, b.parentElement!.getBoundingClientRect().height]);
    expect(alto).toEqual([50, 50]);
    if (!pc(page)) {
      await expect(page.getByText('Última actualización: 31 de octubre de 2026')).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Secciones' })).toBeHidden();
      await page.getByRole('button', { name: /Política de Cancelación/ }).click();
      await expect(page).toHaveURL(/seccion=2/);
      await expect(page.getByRole('heading', { level: 1, name: 'Política de Cancelación' })).toBeVisible();
      await expect(page.getByText('Términos · sección 2')).toBeVisible();
    } else {
      await expect(page.getByRole('heading', { name: 'Secciones' })).toBeVisible();
      // La Introducción de los Términos de arranque está vacía: abre en la sección 1, con su título (p14-d.js:119).
      await expect(page.getByRole('button', { name: /Introducción/ })).not.toHaveAttribute('aria-current');
      await expect(page.getByRole('button', { name: /Reservaciones/ })).toHaveAttribute('aria-current', 'true');
      await expect(page.getByLabel('Título de la sección')).toHaveValue(/Reservaciones/);
      await page.getByRole('button', { name: /Política de Cancelación/ }).click();
      await expect(page.getByRole('button', { name: /Política de Cancelación/ })).toHaveAttribute('aria-current', 'true');
    }
    const caja = page.getByRole('textbox', { name: 'Texto', exact: true });
    // El párrafo sin marca, los puntos con «• » y un renglón vacío entre los dos (decisión A, 2026-12-13).
    await expect(caja).toHaveText('Cancelaciones sin cargo: hasta 6 horas antes del inicio de la clase.\n\n• Cancelaciones con menos de 6 horas: se pierde la clase del paquete\n• No presentarse (no-show): se pierde la clase del paquete\n• Llegadas tarde de más de 10 minutos: por seguridad, no podrás tomar la clase', { useInnerText: true });
    await expect(page.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
    await agregarRenglon(page, 'Una línea nueva.');
    await page.getByRole('button', { name: 'Guardar los cambios' }).click();
    const hoja = page.getByRole('dialog', { name: '¿Qué tanto cambió?' });
    // Bajo el título, el texto y la sección solo en ventana (en celular, un solo renglón de apoyo: el de la opción).
    if (pc(page)) await expect(hoja.getByText('Términos y condiciones · Política de Cancelación')).toBeVisible();
    else await expect(hoja.getByText('Nadie tiene que aceptar de nuevo.')).toBeVisible();
    // Una sola salida: la ✕ de arriba (D-69; crítica 1, 2026-12-15), sin otro «Cerrar» abajo.
    await expect(hoja.getByRole('button', { name: /Cerrar/ })).toHaveCount(1);
    await expect(hoja.getByRole('button', { name: 'Cerrar', exact: true })).toBeVisible();
    await expect(hoja.getByRole('radio', { name: /Solo corregí algo/ })).toHaveAttribute('aria-checked', 'true');
    await expect(hoja.getByRole('button', { name: 'Guardar sin pedirles nada' })).toBeVisible();
    await hoja.getByRole('radio', { name: /Solo corregí algo/ }).press('ArrowRight');
    await expect(hoja.getByRole('radio', { name: /Es un cambio de fondo/ })).toBeFocused();
    await expect(hoja.getByRole('button', { name: 'Guardar y pedirles que acepten' })).toBeVisible();
    await expect(hoja.getByText(/Se les pedirá aceptarlo a \d+ alumnas|Se le pedirá aceptarlo a 1 alumna|Hoy no hay alumnas a quienes pedírselo/)).toBeVisible();
    await revisarAccesibilidad(page);
    // Sin «Regresar al texto»: la ✕ arriba es la salida (D-69; crítica 1, 2026-12-15).
    await expect(hoja.getByRole('button', { name: 'Regresar al texto' })).toHaveCount(0);
    await hoja.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(hoja).toBeHidden();
    await expect(caja).toContainText('Una línea nueva.');
  });

  test('la caja guarda lo que se ve: sin negritas ni lo que se suelta con formato', async ({ page }) => {
    await visit(page, '/panel/ajustes/textos/terminos?seccion=3');
    const caja = page.getByRole('textbox', { name: 'Texto', exact: true });
    const conFormato = () => caja.evaluate((el) => el.querySelectorAll('b, i, u, strong, em, span, font, [style]').length);
    await caja.click();
    await page.keyboard.press('Control+End');
    await page.keyboard.press('Enter');
    for (const atajo of ['Control+B', 'Control+I', 'Control+U']) await page.keyboard.press(atajo);
    await page.keyboard.type('sin formato');
    await expect(caja).toContainText('sin formato');
    expect(await conFormato()).toBe(0);
    // Lo que se suelta encima (al final del último renglón) entra como texto llano.
    await caja.evaluate((el) => {
      const r = el.lastElementChild!.getBoundingClientRect();
      const datos = new DataTransfer();
      datos.setData('text/html', '<b>suelto</b>');
      datos.setData('text/plain', ' suelto');
      el.dispatchEvent(new DragEvent('drop', { dataTransfer: datos, clientX: r.right - 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true }));
    });
    await expect(caja).toContainText('sin formato suelto');
    expect(await conFormato()).toBe(0);
  });

  test('borrar todo y volver a escribir deja cada renglón en su bloque', async ({ page }) => {
    await visit(page, '/panel/ajustes/textos/terminos?seccion=3');
    const caja = page.getByRole('textbox', { name: 'Texto', exact: true });
    await caja.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.press('Delete');
    await page.keyboard.type('Uno');
    await page.keyboard.press('Enter');
    await page.keyboard.type('• dos');
    // Cada renglón en su `<div>` (los 8 entre renglones del dibujo) y el cursor donde iba.
    expect(await caja.evaluate((el) => [...el.childNodes].map((n) => n.nodeName))).toEqual(['DIV', 'DIV']);
    await expect(caja).toHaveText('Uno\n• dos', { useInnerText: true });
  });

  test('deshacer después de borrar todo no deja un bloque vacío arriba', async ({ page }) => {
    await visit(page, '/panel/ajustes/textos/terminos?seccion=3');
    const caja = page.getByRole('textbox', { name: 'Texto', exact: true });
    await caja.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.press('Delete');
    await page.keyboard.type('Uno');
    await page.keyboard.press('Enter');
    await page.keyboard.type('dos');
    for (let i = 0; i < 3; i++) await page.keyboard.press('Control+Z');
    // Ningún `<div></div>` a la vista (con su margen de 8): el primer renglón sigue a 14 del borde, como el relleno del
    // dibujo, y lo que se guarda no empieza con un renglón de más.
    const { vacios, arriba, texto } = await caja.evaluate((el) => {
      const vistos = [...el.children].filter((d) => getComputedStyle(d).display !== 'none');
      return {
        vacios: vistos.filter((d) => !d.hasChildNodes()).length,
        arriba: vistos[0]!.getBoundingClientRect().top - el.getBoundingClientRect().top,
        texto: (el as HTMLElement).innerText,
      };
    });
    expect(vacios).toBe(0);
    expect(arriba).toBe(14);
    expect(texto.startsWith('\n')).toBe(false);
  });

  test('un espacio duro pegado se guarda como espacio normal', async ({ page }) => {
    await visit(page, '/panel/ajustes/textos/terminos?seccion=3');
    const caja = page.getByRole('textbox', { name: 'Texto', exact: true });
    await caja.click();
    await page.keyboard.press('Control+End');
    await page.keyboard.press('Enter');
    await caja.evaluate((el) => {
      const datos = new DataTransfer();
      datos.setData('text/plain', 'Pegado con espacio duro');
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: datos, bubbles: true, cancelable: true }));
    });
    await expect(caja).toContainText('Pegado');
    // Lo que va a la acción de guardar (se corta: no se guarda nada).
    let enviado = '';
    await page.route('**/panel/ajustes/textos/**', async (route) => {
      if (!ACCION(route.request())) return route.continue();
      enviado = route.request().postData() ?? '';
      await route.abort();
    });
    await page.getByRole('button', { name: 'Guardar los cambios' }).click();
    await page.getByRole('dialog', { name: '¿Qué tanto cambió?' }).getByRole('button', { name: 'Guardar sin pedirles nada' }).click();
    await expect(page.getByRole('main').getByRole('alert')).toBeVisible();
    expect(enviado).toContain('Pegado con espacio duro');
    expect(enviado).not.toContain(' ');
  });

  test('el contacto del estudio no se enseña en la caja', async ({ page }) => {
    await visit(page, '/panel/ajustes/textos/terminos?parte=Contacto');
    const caja = page.getByRole('textbox', { name: 'Texto', exact: true });
    await expect(caja).toHaveText('¿Tienes preguntas sobre estos términos? Estamos aquí para ayudarte:', { useInnerText: true });
    await expect(page.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
  });

  test('guardando y sin internet: el error va en el editor y lo escrito se queda', async ({ page }) => {
    await visit(page, '/panel/ajustes/textos/terminos?seccion=3');
    await agregarRenglon(page, 'Cambio que no se guarda.');
    await page.route('**/panel/ajustes/textos/**', async (route) => {
      if (!ACCION(route.request())) return route.continue();
      await new Promise((r) => setTimeout(r, 1200));
      await route.abort();
    });
    await page.getByRole('button', { name: 'Guardar los cambios' }).click();
    await page.getByRole('dialog', { name: '¿Qué tanto cambió?' }).getByRole('button', { name: 'Guardar sin pedirles nada' }).click();
    await expect(page.getByRole('button', { name: 'Guardando…' })).toBeVisible();
    await expect(page.getByRole('main').getByRole('alert')).toHaveText('No se pudo guardar. Revisa tu internet y vuelve a intentar.');
    await expect(page.getByRole('textbox', { name: 'Texto', exact: true })).toContainText('Cambio que no se guarda.');
  });

  test('el error del servidor va junto a su campo, con lo escrito', async ({ page }) => {
    await visit(page, '/panel/ajustes/textos/terminos?seccion=2');
    await page.getByLabel('Título de la sección').fill('');
    await page.getByRole('button', { name: 'Guardar los cambios' }).click();
    await page.getByRole('dialog', { name: '¿Qué tanto cambió?' }).getByRole('button', { name: 'Guardar sin pedirles nada' }).click();
    await expect(page.getByRole('main').getByRole('alert')).toHaveText('Cada sección lleva su título.');
    await expect(page.getByLabel('Título de la sección')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByLabel('Título de la sección')).toBeFocused();
  });

  test('alguien guardó mientras lo veías: lo escrito se queda y «Guardar mi texto» no vuelve a preguntar', async ({ page }) => {
    await visit(page, '/panel/ajustes/textos/terminos?seccion=3');
    await agregarRenglon(page, 'Mi texto.');
    await sinGuardar(page, ',{"tipo":"parrafo","texto":"Mi texto."}', '', true);
    await page.getByRole('button', { name: 'Guardar los cambios' }).click();
    await page.getByRole('dialog', { name: '¿Qué tanto cambió?' }).getByRole('button', { name: 'Guardar sin pedirles nada' }).click();
    await expect(page.getByRole('main').getByRole('alert')).toHaveText('Alguien cambió esto mientras lo veías.');
    await expect(page.getByRole('textbox', { name: 'Texto', exact: true })).toContainText('Mi texto.');
    await page.getByRole('button', { name: 'Guardar mi texto' }).click();
    await expect(page.getByText('Listo. Los Términos ya están al día.')).toBeVisible();
    await expect(page.getByRole('dialog', { name: '¿Qué tanto cambió?' })).toHaveCount(0);
  });

  test('el error de la caja va debajo de ella y la marca', async ({ page }) => {
    await visit(page, '/panel/ajustes/textos/terminos?seccion=3');
    const caja = page.getByRole('textbox', { name: 'Texto', exact: true });
    await caja.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.press('Delete');
    await page.getByRole('button', { name: 'Guardar los cambios' }).click();
    await page.getByRole('dialog', { name: '¿Qué tanto cambió?' }).getByRole('button', { name: 'Guardar sin pedirles nada' }).click();
    await expect(page.getByRole('main').getByRole('alert')).toHaveText('Cada sección lleva al menos un párrafo o una lista.');
    await expect(caja).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByLabel('Título de la sección')).not.toHaveAttribute('aria-invalid');
  });

  test('alguien guardó mientras lo veías: «Ver el que quedó guardado» deja el texto guardado', async ({ page }) => {
    await visit(page, '/panel/ajustes/textos/terminos?seccion=3');
    const caja = page.getByRole('textbox', { name: 'Texto', exact: true });
    await agregarRenglon(page, 'Mi texto.');
    await sinGuardar(page, ',{"tipo":"parrafo","texto":"Mi texto."}', '', true);
    await page.getByRole('button', { name: 'Guardar los cambios' }).click();
    await page.getByRole('dialog', { name: '¿Qué tanto cambió?' }).getByRole('button', { name: 'Guardar sin pedirles nada' }).click();
    await expect(page.getByRole('main').getByRole('alert')).toHaveText('Alguien cambió esto mientras lo veías.');
    await page.getByRole('button', { name: 'Ver el que quedó guardado' }).click();
    await expect(caja).not.toContainText('Mi texto.');
    await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Guardar mi texto' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
  });

  test('alguien guardó mientras lo veías y «Guardar mi texto» no llega: el error solo y las dos salidas', async ({ page }) => {
    await visit(page, '/panel/ajustes/textos/terminos?seccion=3');
    const caja = page.getByRole('textbox', { name: 'Texto', exact: true });
    await agregarRenglon(page, 'Mi texto.');
    await sinGuardar(page, ',{"tipo":"parrafo","texto":"Mi texto."}', '', true);
    await page.getByRole('button', { name: 'Guardar los cambios' }).click();
    await page.getByRole('dialog', { name: '¿Qué tanto cambió?' }).getByRole('button', { name: 'Guardar sin pedirles nada' }).click();
    await expect(page.getByRole('main').getByRole('alert')).toHaveText('Alguien cambió esto mientras lo veías.');
    // Sin internet: la última regla puesta va primero.
    const sinRed = async (route: Route) => (ACCION(route.request()) ? route.abort() : route.fallback());
    await page.route('**/panel/ajustes/textos/**', sinRed);
    await page.getByRole('button', { name: 'Guardar mi texto' }).click();
    await expect(page.getByRole('main').getByRole('alert')).toHaveText('No se pudo guardar. Revisa tu internet y vuelve a intentar.');
    await expect(page.getByRole('button', { name: 'Guardar mi texto' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ver el que quedó guardado' })).toBeVisible();
    await expect(caja).toContainText('Mi texto.');
    // Con internet otra vez, la misma salida guarda.
    await page.unroute('**/panel/ajustes/textos/**', sinRed);
    await page.getByRole('button', { name: 'Guardar mi texto' }).click();
    await expect(page.getByText('Listo. Los Términos ya están al día.')).toBeVisible();
  });

  test('desde Políticas, «Abrir los Términos» abre esa sección', async ({ page }) => {
    await visit(page, CANCELACION);
    await expect(page.getByLabel('Título de la sección')).toHaveValue('Política de Cancelación');
    if (!pc(page)) await expect(page.getByRole('heading', { level: 1, name: 'Política de Cancelación' })).toBeVisible();
  });

  test('salir de una sección con cambios pregunta', async ({ page }) => {
    await visit(page, '/panel/ajustes/textos/terminos?seccion=1');
    await agregarRenglon(page, 'Otro texto');
    if (pc(page)) await page.getByRole('button', { name: /Paquetes/ }).click();
    else await page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' }).click();
    await expect(page.getByRole('alertdialog', { name: '¿Salir sin guardar?' })).toBeVisible();
  });

  test('en celular, la ✕ del editor regresa a la lista de secciones', async ({ page }) => {
    test.skip(pc(page), 'En computadora la lista y el editor van juntos');
    await visit(page, '/panel/ajustes/textos/terminos');
    await page.getByRole('button', { name: /Paquetes/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Paquetes' })).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Términos y condiciones' })).toBeVisible();
    await expect(page).toHaveURL(/\/panel\/ajustes\/textos\/terminos$/);
    // Entrando directo a una sección, la ✕ también lleva a la lista.
    await visit(page, CANCELACION);
    await page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Términos y condiciones' })).toBeVisible();
  });
});

test.describe('sin el permiso', () => {
  test.use({ storageState: COACH });
  test('la coach no la ve', async ({ page }) => {
    await visit(page, '/panel/ajustes/textos');
    await expect(page.getByRole('link', { name: /Términos y condiciones/ })).toHaveCount(0);
    await visit(page, '/panel/ajustes/textos/terminos');
    await expect(page.getByRole('textbox', { name: 'Texto', exact: true })).toHaveCount(0);
  });
});

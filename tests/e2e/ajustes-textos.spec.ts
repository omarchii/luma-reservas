import { expect, test, type Page } from '@playwright/test';
import { COACH, DUENA, revisarAccesibilidad, visit } from './helpers';

/*
 * Ajustes › Textos legales (plan de Ajustes, C6). No guarda los Términos (la base es compartida: un cambio de fondo les
 * pide aceptarlos a todas las alumnas de las otras pruebas, y una corrección cambia su «Última actualización»); guardar de
 * verdad lo prueba la ida y vuelta, al final de todo. Por ahora solo los Términos tienen pantalla (ELECCIONES-P3,
 * 2026-12-13): el Aviso de privacidad y el Permiso de salud van apagados.
 */

const ACCION = (r: { method(): string; headers(): Record<string, string> }) => r.method() === 'POST' && !!r.headers()['next-action'];
const pc = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;
const CANCELACION = '/panel/ajustes/textos/terminos?parte=Pol%C3%ADtica%20de%20Cancelaci%C3%B3n';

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

  test('la lista: tres textos, solo los Términos abren, el permiso de salud provisional y dónde se leen', async ({ page }) => {
    await visit(page, '/panel/ajustes/textos');
    await expect(page.getByRole('heading', { level: 1, name: 'Textos legales' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Términos y condiciones.*secciones · 31 de octubre de 2026/ })).toBeVisible();
    await expect(page.getByText('Aviso de privacidad', { exact: true })).toBeVisible();
    await expect(page.getByText(/secciones · 5 de diciembre de 2026/)).toBeVisible();
    await expect(page.getByText('Una frase', { exact: true })).toBeVisible();
    await expect(page.getByText('Falta que lo revise un abogado')).toBeVisible();
    await expect(page.getByRole('link', { name: /Aviso de privacidad|Permiso de salud/ })).toHaveCount(0);
    await expect(page.getByText('Se leen en la app y en lumapilates.mx')).toBeVisible();
    await revisarAccesibilidad(page);
    await page.getByRole('link', { name: /Términos y condiciones/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Términos y condiciones' })).toBeVisible();
  });

  test('el Aviso de privacidad y el Permiso de salud todavía no se abren', async ({ page }) => {
    for (const doc of ['privacidad', 'salud']) {
      // «No encontrada» (con `loading.tsx` la respuesta ya salió con 200: Next pinta su página de no encontrada).
      await page.goto(`/panel/ajustes/textos/${doc}`);
      await expect(page.getByRole('heading', { level: 1, name: 'Uy, aquí no hay nada.' })).toBeVisible();
      await expect(page.getByRole('textbox', { name: 'Texto', exact: true })).toHaveCount(0);
    }
  });

  test('Términos: secciones, el editor, «Cambia algo primero» y la hoja sin ✕', async ({ page }) => {
    await visit(page, '/panel/ajustes/textos/terminos');
    await expect(page.getByRole('button', { name: /Introducción/ })).toHaveCount(0);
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
      // Abre elegida la primera.
      await expect(page.getByRole('button', { name: /Reservaciones/ })).toHaveAttribute('aria-current', 'true');
      await expect(page.getByLabel('Título de la sección')).toHaveValue('Reservaciones');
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
    await expect(hoja.getByText('Términos y condiciones · Política de Cancelación')).toBeVisible();
    await expect(hoja.getByRole('button', { name: /Cerrar/ })).toHaveCount(0);
    await expect(hoja.getByRole('radio', { name: /Solo corregí algo/ })).toHaveAttribute('aria-checked', 'true');
    await expect(hoja.getByRole('button', { name: 'Guardar sin pedirles nada' })).toBeVisible();
    await hoja.getByRole('radio', { name: /Solo corregí algo/ }).press('ArrowRight');
    await expect(hoja.getByRole('radio', { name: /Es un cambio de fondo/ })).toBeFocused();
    await expect(hoja.getByRole('button', { name: 'Guardar y pedirles que acepten' })).toBeVisible();
    await expect(hoja.getByText(/Se les pedirá aceptarlo/)).toHaveCount(0);
    await revisarAccesibilidad(page);
    await hoja.getByRole('button', { name: 'Regresar al texto' }).click();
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

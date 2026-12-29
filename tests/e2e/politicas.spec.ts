import { expect, test, type Page } from '@playwright/test';
import { COACH, DUENA, RECEPCION, revisarAccesibilidad, visit } from './helpers';

// Ajustes › Políticas (plan de Ajustes, C5). Lo que guarda va solo en computadora y deja todo como estaba. «Avisar a las
// alumnas» nunca llega al servidor: les llegaría a las alumnas de las pruebas (se aprieta sin internet).
const RUTA = '/panel/ajustes/politicas';
const esCel = (p: Page) => (p.viewportSize()?.width ?? 0) < 1024;
const regla = (p: Page, titulo: string) => p.getByRole('main').getByRole('button', { name: new RegExp(`^${titulo}`) });
/** En celular y tableta abre al llegar «Cobro en línea», el primero (H9, `p16cob`); «Cancelar» se abre a mano. */
const abrirCancelar = async (p: Page) => {
  if (esCel(p)) await p.getByRole('button', { name: 'Cancelar', exact: true }).click();
};

/**
 * Contesta las acciones de la página (van por POST) con la respuesta del servidor cambiada: así «Ya quedó guardado» sale
 * con 12 alumnas aunque en esta base nadie use la app. `cambiar` recibe el texto de la respuesta.
 */
async function cambiarRespuestas(page: Page, cambiar: (texto: string) => string) {
  await page.route(`**${RUTA}*`, async (r) => {
    if (r.request().method() !== 'POST') return r.continue();
    const response = await r.fetch();
    await r.fulfill({ response, body: cambiar(await response.text()) });
  });
}
const conAviso = (tipo: 'cambia' | 'yaNoCambia', alumnas: number) => (t: string) => t.replace(/"aviso":(null|\{[^}]*\})/, `"aviso":{"tipo":"${tipo}","alumnas":${alumnas}}`);

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });

  test('las 19 reglas por grupos: en celular uno abierto a la vez, en computadora todos', async ({ page }) => {
    await visit(page, RUTA);
    await expect(page.getByRole('heading', { level: 1, name: 'Políticas' })).toBeVisible();
    // «Cobro en línea» va primero (H9) y, en celular, es el que abre al llegar.
    await expect(page.getByRole('main').getByRole('heading', { level: 2 }).first()).toContainText('Cobro en línea');
    if (esCel(page)) await expect(page.getByRole('button', { name: 'Cobro en línea', exact: true })).toHaveAttribute('aria-expanded', 'true');
    await abrirCancelar(page);
    await expect(regla(page, 'Cancela sin perder su clase')).toContainText('Hasta 6 horas antes');
    if (esCel(page)) {
      await expect(regla(page, 'Se puede reservar')).toHaveCount(0);
      await page.getByRole('button', { name: 'Reservar', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Reservar', exact: true })).toHaveAttribute('aria-expanded', 'true');
      await expect(regla(page, 'Se puede reservar')).toContainText('Hasta que empieza');
      await expect(regla(page, 'Cancela sin perder su clase')).toHaveCount(0);
    } else {
      for (const t of ['Se puede reservar', 'Le pedimos llegar', 'Tiempo para tomar un lugar', 'El lugar va por turnos', 'Clases por día', 'Días de pausa por paquete', 'Recordarle su clase', 'Avisarle que su paquete vence', 'Avisarle que le quedan pocas', 'Las metas que se festejan', 'Se puede pasar lista', 'Quien da la clase ve lo de salud', 'Sin venir', 'Nuevas', 'Renovación']) {
        await expect(regla(page, t)).toBeVisible();
      }
      await expect(page.getByRole('main').getByRole('switch')).toHaveCount(4); // con «Cobrar en línea» (H9)
    }
    // «Para seguimiento», el último grupo (grupo F).
    const grupos = page.getByRole('main').getByRole('heading', { level: 2 });
    await expect(grupos.last()).toContainText('Para seguimiento');
    await revisarAccesibilidad(page);
  });

  test('«Para seguimiento»: «Sin venir», «Nuevas» y «Renovación», cada hoja con su renglón; «Su paquete vence» con el suyo', async ({ page }) => {
    await visit(page, RUTA);
    if (esCel(page)) await page.getByRole('button', { name: 'Para seguimiento', exact: true }).click();
    await expect(regla(page, 'Sin venir')).toContainText('Después de 30 días');
    await expect(regla(page, 'Nuevas')).toContainText('Sus primeros 30 días');
    await expect(regla(page, 'Renovación')).toContainText('Hasta 30 días después');
    await regla(page, 'Sin venir').click();
    let h = page.getByRole('dialog', { name: '¿Después de cuántos días sin venir?' });
    await expect(h.getByText('Sale en Sin venir, en Alumnas y en el Inicio.')).toBeVisible();
    await h.getByRole('button', { name: 'Más' }).click();
    await expect(h.getByText('Hoy: después de 30 días')).toBeVisible();
    await expect(h.getByRole('button', { name: 'Guardar: después de 35 días' })).toBeEnabled();
    // Sin «No, dejarlo así»: la ✕ arriba es la salida (D-69; crítica 1, 2026-12-15).
    await expect(h.getByRole('button', { name: 'No, dejarlo así' })).toHaveCount(0);
    await h.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(h).toBeHidden();
    await regla(page, 'Nuevas').click();
    h = page.getByRole('dialog', { name: '¿Cuántos días cuenta como nueva?' });
    await expect(h.getByText('Sale en Nuevas, en Alumnas y en el Inicio.')).toBeVisible();
    await h.getByRole('button', { name: 'Más' }).click();
    await expect(h.getByRole('button', { name: 'Guardar: sus primeros 35 días' })).toBeEnabled();
    // Sin «No, dejarlo así»: la ✕ arriba es la salida (D-69; crítica 1, 2026-12-15).
    await expect(h.getByRole('button', { name: 'No, dejarlo así' })).toHaveCount(0);
    await h.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(h).toBeHidden();
    await regla(page, 'Renovación').click();
    h = page.getByRole('dialog', { name: '¿Cuántos días tiene para renovar?' });
    await expect(h.getByText('Los meses pasados se vuelven a contar con este plazo.')).toBeVisible();
    await h.getByRole('button', { name: 'Más' }).click();
    await expect(h.getByRole('button', { name: 'Guardar: hasta 35 días después' })).toBeEnabled();
    await h.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(h).toBeHidden();
    if (esCel(page)) await page.getByRole('button', { name: 'Avisos a la alumna', exact: true }).click();
    await regla(page, 'Avisarle que su paquete vence').click();
    h = page.getByRole('dialog', { name: '¿Cuánto antes se le avisa?' });
    await expect(h.getByText('Desde ese día sale en Vencen pronto, en Alumnas.')).toBeVisible();
    // Sin «No, dejarlo así»: la ✕ arriba es la salida (D-69; crítica 1, 2026-12-15).
    await expect(h.getByRole('button', { name: 'No, dejarlo así' })).toHaveCount(0);
    await h.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(h).toBeHidden();
  });

  test('un número: la hoja con − y +, guardar, y de regreso', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Guarda: solo en computadora.');
    await visit(page, RUTA);
    await regla(page, 'Avisarle que le quedan pocas').click();
    const h = page.getByRole('dialog', { name: '¿Con cuántas clases se le avisa?' });
    await expect(h.getByText('Como está hoy')).toBeVisible();
    await expect(h.getByText('Le llega por donde ella eligió.')).toHaveCount(0); // D-54: sin renglón de apoyo
    await expect(h.getByRole('button', { name: 'Cambia el número primero' })).toBeDisabled();
    await h.getByRole('button', { name: 'Más' }).click();
    await expect(h.getByText('Hoy: al llegar a 2')).toBeVisible();
    await revisarAccesibilidad(page, '[role="dialog"]');
    await h.getByRole('button', { name: 'Guardar: al llegar a 3' }).click();
    await expect(page.getByText('Listo. Avisarle que le quedan pocas: al llegar a 3.')).toBeVisible();
    await expect(h).toBeHidden();
    await expect(regla(page, 'Avisarle que le quedan pocas')).toContainText('Al llegar a 3');
    await regla(page, 'Avisarle que le quedan pocas').click();
    await h.getByRole('button', { name: 'Menos' }).click();
    await h.getByRole('button', { name: 'Guardar: al llegar a 2' }).click();
    await expect(h).toBeHidden();
    await expect(regla(page, 'Avisarle que le quedan pocas')).toContainText('Al llegar a 2');
  });

  test('el «Listo» de un número trae «Deshacer» y lo regresa', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Guarda: solo en computadora.');
    await visit(page, RUTA);
    await regla(page, 'Recordarle su clase').click();
    const h = page.getByRole('dialog', { name: '¿Cuánto antes se le recuerda?' });
    await h.getByRole('button', { name: 'Más' }).click();
    await h.getByRole('button', { name: 'Guardar: 4 horas antes' }).click();
    await expect(page.getByText('Listo. Recordarle su clase: 4 horas antes.')).toBeVisible();
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
    await expect(regla(page, 'Recordarle su clase')).toContainText('3 horas antes');
  });

  test('«Cancela sin perder su clase»: subir las horas pide desde cuándo; «Cambiar el número» regresa', async ({ page }) => {
    await visit(page, RUTA);
    await abrirCancelar(page);
    await regla(page, 'Cancela sin perder su clase').click();
    const h = page.getByRole('dialog');
    await expect(h).toHaveAccessibleName('¿Hasta cuándo cancela sin perderla?');
    await h.getByRole('button', { name: 'Más' }).click();
    await h.getByRole('button', { name: 'Seguir: hasta 7 horas antes' }).click();
    await expect(h).toHaveAccessibleName('¿Desde cuándo vale?');
    const pista = h.getByRole('group', { name: 'Desde cuándo' });
    await expect(pista.getByRole('button', { name: 'Hoy' })).toHaveAttribute('aria-pressed', 'true'); // abre en Hoy
    await expect(pista.getByRole('button')).toHaveCount(3);
    await expect(h.getByRole('button', { name: 'Guardar, desde hoy' })).toBeEnabled();
    await revisarAccesibilidad(page, '[role="dialog"]');
    await h.getByRole('button', { name: 'Cambiar el número' }).click();
    await expect(h).toHaveAccessibleName('¿Hasta cuándo cancela sin perderla?');
    await expect(h.getByText('Hasta 7 horas antes', { exact: true })).toBeVisible();
    // Bajarlas guarda y vale ya: el botón dice «Guardar: ».
    await h.getByRole('button', { name: 'Menos' }).click();
    await h.getByRole('button', { name: 'Menos' }).click();
    await expect(h.getByRole('button', { name: 'Guardar: hasta 5 horas antes' })).toBeEnabled();
    // Sin «No, dejarlo así»: la ✕ arriba es la salida (D-69; crítica 1, 2026-12-15).
    await expect(h.getByRole('button', { name: 'No, dejarlo así' })).toHaveCount(0);
    await h.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(h).toBeHidden();
  });

  test('guardar para otro día: avisar, los Términos, el renglón en gris y «Quitar el cambio»', async ({ page, context }, info) => {
    test.skip(info.project.name !== 'computadora', 'Guarda: solo en computadora.');
    await visit(page, RUTA);
    const r = regla(page, 'Cancela sin perder su clase');
    await r.click();
    const h = page.getByRole('dialog');
    await h.getByRole('button', { name: 'Más' }).click();
    await h.getByRole('button', { name: 'Seguir: hasta 7 horas antes' }).click();
    const otra = h.getByRole('group', { name: 'Desde cuándo' }).getByRole('button').nth(1);
    const etiqueta = (await otra.innerText()).trim(); // «Vie 18 dic»
    const diaMes = etiqueta.replace(/^\S+\s/, ''); // «18 dic»
    await otra.click();
    await expect(otra).toHaveAttribute('aria-pressed', 'true');
    // Un solo renglón: con reservas, el tiempo; sin ellas, que hasta ese día vale lo de hoy.
    await expect(h.getByText(/^(Hasta ese día vale lo de hoy\.|Les? queda menos tiempo para cancelar sin perderla\.)$/)).toBeVisible();
    // «Ya quedó guardado» con 12 alumnas (la respuesta, cambiada: nadie usa la app en esta base).
    await cambiarRespuestas(page, conAviso('cambia', 12));
    await h.getByRole('button', { name: `Guardar, desde el ${etiqueta.charAt(0).toLowerCase()}${etiqueta.slice(1)}` }).click();
    await expect(h).toHaveAccessibleName('Ya quedó guardado');
    await page.unroute(`**${RUTA}*`);
    await expect(h.getByText('alumnas usan la app')).toBeVisible();
    await expect(h.getByText('Les llega un aviso en su app.')).toBeVisible();
    await revisarAccesibilidad(page, '[role="dialog"]');
    // Sin internet: «No se pudo avisar» (y así no les llega a las alumnas de las pruebas).
    await context.setOffline(true);
    await h.getByRole('button', { name: 'Avisar a las 12 alumnas' }).click();
    await expect(h.getByRole('alert')).toHaveText('No se pudo avisar. Revisa tu internet y vuelve a intentar.');
    await expect(h.getByText('Les llega un aviso en su app.')).toHaveCount(0); // el error va solo
    await context.setOffline(false);
    await h.getByRole('button', { name: 'No avisar' }).click();
    // Después, los Términos (ya existe Textos legales).
    await expect(h).toHaveAccessibleName('Los Términos dicen otra cosa');
    await expect(h.getByText('Dicen «hasta 6 horas antes».')).toBeVisible();
    await expect(h.getByRole('link', { name: 'Abrir los Términos' })).toHaveAttribute('href', '/panel/ajustes/textos/terminos?parte=Pol%C3%ADtica%20de%20Cancelaci%C3%B3n');
    // Sin «Ahora no»: se sale con la ✕ (D-69; crítica 1, 2026-12-15).
    await expect(h.getByRole('button', { name: 'Ahora no' })).toHaveCount(0);
    await h.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText(`Listo. Cancela sin perder su clase: hasta 7 horas antes desde el ${diaMes}.`)).toBeVisible();
    await expect(r).toContainText(`Cambia a 7 horas el ${diaMes}`);
    await expect(r).toContainText('Hasta 6 horas antes');
    // «Quitar el cambio» sin preguntar; si ya se les había avisado, la hoja «Ya no cambia…» (la respuesta, cambiada).
    await r.click();
    await expect(h.getByText('Como está hoy')).toBeVisible();
    await cambiarRespuestas(page, conAviso('yaNoCambia', 12));
    await h.getByRole('button', { name: `Quitar el cambio del ${diaMes}` }).click();
    await expect(h).toHaveAccessibleName(`Ya no cambia el ${diaMes}`);
    await page.unroute(`**${RUTA}*`);
    await expect(h.getByText('alumnas sabían del cambio')).toBeVisible();
    await expect(h.getByRole('button', { name: 'Avisarles que ya no cambia' })).toBeVisible();
    await h.getByRole('button', { name: 'No avisar' }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText(`Listo. Ya no cambia el ${diaMes}.`)).toBeVisible();
    await expect(r).not.toContainText('Cambia a');
  });

  test('mientras quita el cambio, − + se ven igual y no hay ✕ pero no hacen nada, y la hoja no se cierra', async ({ page }) => {
    // `?programado=` (solo en pruebas): el cambio no está en la base, así que quitarlo no escribe nada.
    const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Cancun' }).format(new Date(Date.now() + 7 * 86_400_000));
    await visit(page, `${RUTA}?programado=${dia}`);
    await abrirCancelar(page);
    let soltar = () => {};
    const suelta = new Promise<void>((ok) => (soltar = ok));
    await page.route(`**${RUTA}*`, async (r) => {
      if (r.request().method() === 'POST') await suelta;
      await r.continue();
    });
    const r = regla(page, 'Cancela sin perder su clase');
    await r.click();
    const h = page.getByRole('dialog');
    await h.getByRole('button', { name: /^Quitar el cambio del / }).click();
    await expect(h.getByRole('button', { name: 'Quitando el cambio…' })).toBeDisabled();
    await expect(h.getByRole('button', { name: 'Más' })).toBeEnabled(); // se ve igual que en el dibujo…
    await h.getByRole('button', { name: 'Más' }).click();
    await expect(h.getByText('Hasta 6 horas antes', { exact: true })).toBeVisible(); // …pero no cambia el número
    // Mientras quita no hay ✕ ni «No, dejarlo así» (D-69; crítica 1, 2026-12-15): lo que se puede tocar no cierra.
    await expect(h.getByRole('button', { name: 'Cerrar', exact: true })).toHaveCount(0);
    await page.keyboard.press('Escape');
    // Ni se cierra: sigue abierta de verdad (con su marca de abierta y sin la de cerrándose), también tras un momento.
    await page.waitForTimeout(600);
    await expect(h).toBeVisible();
    await expect(h).toHaveAttribute('data-open', '');
    await expect(h).not.toHaveAttribute('data-ending-style');
    await expect(h).toHaveAccessibleName('¿Hasta cuándo cancela sin perderla?');
    soltar();
    await expect(page.getByText(/^Listo\. Ya no cambia el /)).toBeVisible();
    await expect(h).toBeHidden();
    await page.unroute(`**${RUTA}*`);
  });

  test('sin «Deshacer» si antes había un cambio para otro día', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Guarda: solo en computadora.');
    const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Cancun' }).format(new Date(Date.now() + 7 * 86_400_000));
    await visit(page, `${RUTA}?programado=${dia}`);
    const r = regla(page, 'Cancela sin perder su clase');
    const h = page.getByRole('dialog');
    const sinAviso = (t: string) => t.replace(/"aviso":(null|\{[^}]*\})/, '"aviso":null');
    await cambiarRespuestas(page, sinAviso);
    // Subir a 7 desde hoy (sí se guarda): deshacer borraría el cambio de antes, así que el «Listo» va sin «Deshacer».
    await r.click();
    await h.getByRole('button', { name: 'Más' }).click();
    await h.getByRole('button', { name: 'Seguir: hasta 7 horas antes' }).click();
    await h.getByRole('button', { name: 'Guardar, desde hoy' }).click();
    // Ya hay Textos legales: la hoja de los Términos sale antes del «Listo».
    await expect(h).toHaveAccessibleName('Los Términos dicen otra cosa');
    // Sin «Ahora no»: se sale con la ✕ (D-69; crítica 1, 2026-12-15).
    await expect(h.getByRole('button', { name: 'Ahora no' })).toHaveCount(0);
    await h.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(page.getByText('Listo. Cancela sin perder su clase: hasta 7 horas antes.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Deshacer' })).toHaveCount(0);
    // De regreso a 6, igual sin «Deshacer».
    await r.click();
    await h.getByRole('button', { name: 'Menos' }).click();
    await h.getByRole('button', { name: 'Guardar: hasta 6 horas antes' }).click();
    await expect(page.getByText('Listo. Cancela sin perder su clase: hasta 6 horas antes.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Deshacer' })).toHaveCount(0);
    await page.unroute(`**${RUTA}*`);
  });

  test('si al avisar alguien cambió la regla, regresa al número con lo de ahora', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Guarda: solo en computadora.');
    await visit(page, RUTA);
    const r = regla(page, 'Cancela sin perder su clase');
    await r.click();
    const h = page.getByRole('dialog');
    await h.getByRole('button', { name: 'Más' }).click();
    await h.getByRole('button', { name: 'Seguir: hasta 7 horas antes' }).click();
    const otra = h.getByRole('group', { name: 'Desde cuándo' }).getByRole('button').nth(1);
    const diaMes = (await otra.innerText()).trim().replace(/^\S+\s/, '');
    await otra.click();
    await cambiarRespuestas(page, conAviso('cambia', 12));
    await h.getByRole('button', { name: /^Guardar, desde el / }).click();
    await expect(h).toHaveAccessibleName('Ya quedó guardado');
    await page.unroute(`**${RUTA}*`);
    // «Avisar» va con una marca vieja (la regla cambió mientras): el servidor lo niega antes de avisar a nadie.
    await page.route(`**${RUTA}*`, (x) =>
      x.request().method() === 'POST' ? x.continue({ postData: (x.request().postData() ?? '').replace(/"marca":"[^"]*"/, '"marca":"vieja"') }) : x.continue(),
    );
    await h.getByRole('button', { name: 'Avisar a las 12 alumnas' }).click();
    await expect(h).toHaveAccessibleName('¿Hasta cuándo cancela sin perderla?');
    await expect(h.getByRole('alert')).toHaveText('Alguien cambió esto mientras lo veías.');
    await page.unroute(`**${RUTA}*`);
    // Con lo de ahora: el cambio para otro día ya guardado, y se quita para dejar todo como estaba.
    await h.getByRole('button', { name: `Quitar el cambio del ${diaMes}` }).click();
    await expect(page.getByText(`Listo. Ya no cambia el ${diaMes}.`)).toBeVisible();
    await expect(r).not.toContainText('Cambia a');
  });

  test('con Textos legales, la hoja «Los Términos dicen otra cosa» abre los Términos en esa sección', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Guarda: solo en computadora.');
    await visit(page, RUTA);
    await regla(page, 'Cancela sin perder su clase').click();
    const h = page.getByRole('dialog');
    await h.getByRole('button', { name: 'Menos' }).click();
    // Sin nadie a quién avisar (la respuesta, cambiada: así no depende de quién usa la app en esta base).
    await cambiarRespuestas(page, (t) => t.replace(/"aviso":(null|\{[^}]*\})/, '"aviso":null'));
    await h.getByRole('button', { name: 'Guardar: hasta 5 horas antes' }).click();
    await expect(h).toHaveAccessibleName('Los Términos dicen otra cosa');
    await page.unroute(`**${RUTA}*`);
    await expect(h.getByRole('link', { name: 'Abrir los Términos' })).toHaveAttribute('href', '/panel/ajustes/textos/terminos?parte=Pol%C3%ADtica%20de%20Cancelaci%C3%B3n');
    await h.getByRole('link', { name: 'Abrir los Términos' }).click();
    await expect(page).toHaveURL(/\/panel\/ajustes\/textos\/terminos\?parte=/);
    await expect(page.getByRole('button', { name: /Política de Cancelación/ })).toHaveAttribute('aria-current', 'true');
    // Sin el «Listo · Deshacer» de Políticas: la regla ya quedó guardada y en celular taparía las migas y el título (ELECCIONES-P10).
    await expect(page.getByText(/^Listo\. Cancela sin perder su clase/)).toHaveCount(0);
    // Deja la regla como estaba.
    await visit(page, RUTA);
    await regla(page, 'Cancela sin perder su clase').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Más' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Seguir: hasta 6 horas antes' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Guardar, desde hoy' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'No avisar' }).click();
    await expect(regla(page, 'Cancela sin perder su clase')).toContainText('Hasta 6 horas antes');
  });

  test('en la orilla el botón se apaga', async ({ page }) => {
    await visit(page, RUTA);
    if (esCel(page)) await page.getByRole('button', { name: 'Reservar', exact: true }).click();
    await regla(page, 'Se puede reservar').click();
    const h = page.getByRole('dialog', { name: '¿Hasta cuándo se puede reservar?' });
    await expect(h.getByRole('button', { name: 'Menos' })).toBeDisabled();
    await h.getByRole('button', { name: 'Más' }).click();
    await expect(h.getByText('15 min antes', { exact: true })).toBeVisible();
    // Sin «No, dejarlo así»: la ✕ arriba es la salida (D-69; crítica 1, 2026-12-15).
    await expect(h.getByRole('button', { name: 'No, dejarlo así' })).toHaveCount(0);
    await h.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(h).toBeHidden();
  });

  test('el interruptor cambia al instante y «Deshacer» lo regresa', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Guarda: solo en computadora.');
    await visit(page, RUTA);
    const s = page.getByRole('switch', { name: 'Enseñarle su lugar en la fila' });
    await expect(s).not.toBeChecked();
    await s.click();
    await expect(s).toBeChecked();
    await expect(page.getByText('Listo. Cada alumna ya ve su lugar en la fila.')).toBeVisible();
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
    await expect(s).not.toBeChecked();
  });

  test('metas: elegir cambia el botón; la ✕ no guarda', async ({ page }) => {
    await visit(page, RUTA);
    if (esCel(page)) await page.getByRole('button', { name: 'Tu camino', exact: true }).click();
    await regla(page, 'Las metas que se festejan').click();
    const h = page.getByRole('dialog', { name: '¿Qué metas se festejan?' });
    // En celular un solo renglón; en computadora, como el bloque 3 (`e3-metas`).
    if (esCel(page)) {
      await expect(h.getByText('Son clases tomadas.')).toHaveCount(0);
      await expect(h.getByText('Al llegar a esas clases, la app la felicita.')).toBeVisible();
    } else {
      await expect(h.getByText('Son clases tomadas.')).toBeVisible();
      await expect(h.getByText('Al llegar a cada una, la app la felicita.')).toBeVisible();
    }
    await expect(h.getByRole('button', { name: 'Cambia alguna primero' })).toBeDisabled();
    await h.getByRole('button', { name: '5', exact: true }).click();
    await expect(h.getByRole('button', { name: '5', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(h.getByRole('button', { name: 'Guardar 7 metas' })).toBeEnabled();
    // Con cero, el botón del dibujo, apagado.
    for (const m of ['1', '5', '10', '25', '50', '75', '100']) await h.getByRole('button', { name: m, exact: true }).click();
    await expect(h.getByRole('button', { name: 'Elige al menos una' })).toBeDisabled();
    await h.getByRole('button', { name: '5', exact: true }).click();
    await expect(h.getByRole('button', { name: 'Guardar 1 meta' })).toBeEnabled();
    await revisarAccesibilidad(page, '[role="dialog"]');
    // Sin «No, dejarlo así»: la ✕ arriba es la salida (D-69; crítica 1, 2026-12-15).
    await expect(h.getByRole('button', { name: 'No, dejarlo así' })).toHaveCount(0);
    await h.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(h).toBeHidden();
  });

  test('teclado: Enter abre la hoja, Escape la cierra y el foco regresa', async ({ page }) => {
    await visit(page, RUTA);
    await abrirCancelar(page);
    const r = regla(page, 'Cancela sin perder su clase');
    await r.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(r).toBeFocused();
  });

  test('si no se pudo cargar: «No se pudo cargar» con «Intentar de nuevo»', async ({ page }) => {
    await visit(page, `${RUTA}?fallar=politicas`);
    await expect(page.getByRole('heading', { name: 'No se pudo cargar' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Intentar de nuevo' })).toBeVisible();
  });
});

test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });

  test('las ve sin poder cambiarlas', async ({ page }) => {
    // Con un cambio para otro día (`?programado=`, solo en pruebas): lo ve en gris, pero no hay liga ni pasos.
    const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Cancun' }).format(new Date(Date.now() + 7 * 86_400_000));
    await visit(page, `${RUTA}?programado=${dia}`);
    await expect(page.getByText('Solo Gerencia las cambia.')).toBeVisible();
    // «Cobrar en línea» (H9) va sin tocar como el dibujo (a .45, sin candado): de solo lectura, no apagado.
    await expect(page.getByRole('main').getByRole('switch', { name: 'Cobrar en línea' })).toHaveAttribute('aria-readonly', 'true');
    await abrirCancelar(page);
    await expect(page.getByRole('main').getByText('Cancela sin perder su clase')).toBeVisible();
    await expect(page.getByRole('main').getByText(/^Cambia a 8 horas el /)).toBeVisible();
    await expect(regla(page, 'Cancela sin perder su clase')).toHaveCount(0);
    await page.getByRole('main').getByText('Cancela sin perder su clase').click();
    await expect(page.getByRole('button', { name: /^Quitar el cambio/ })).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // Ningún interruptor lleva candado, como el dibujo (decidido el 2026-12-20): todos de solo lectura, no apagados.
    if (!esCel(page)) {
      for (const s of await page.getByRole('main').getByRole('switch').all()) await expect(s).toHaveAttribute('aria-readonly', 'true');
      // Al pulsarlo no se mueve ni abre nada.
      const s = page.getByRole('main').getByRole('switch', { name: 'Enseñarle su lugar en la fila' });
      const antes = (await s.getAttribute('aria-checked')) ?? '';
      await s.click();
      await expect(s).toHaveAttribute('aria-checked', antes);
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    await revisarAccesibilidad(page);
  });
});

test.describe('La coach', () => {
  test.use({ storageState: COACH });

  test('no entra', async ({ page }) => {
    await visit(page, RUTA);
    await expect(page.getByRole('heading', { name: 'Esta parte no está en tu cuenta' })).toBeVisible();
  });
});

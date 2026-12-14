import { devices, expect, test, type Page } from '@playwright/test';
import { PANEL_URL, PUERTO, abrirUnaClase, escribirCodigo, pedirCodigo, ready, visit } from './alumna-helpers';
import { fotoFija } from './capturas-comun';

const ALUMNA_URL = `http://reservas.localhost:${PUERTO}`;

async function reservarUnLugar(a: Page) {
  const lugar = a.getByRole('dialog');
  const libre = lugar.getByRole('button', { name: /, libre$/ }).first();
  const n = (await libre.getAttribute('aria-label'))!.match(/Reformer (\d+)/)![1];
  await libre.click();
  await lugar.getByRole('button', { name: `Reservar el lugar ${n}` }).click();
}

test('un cambio de fondo: nunca a medio reservar, «Mientras lo leías…», acepta, regresa y reserva', async ({ browser }) => {
  test.setTimeout(240_000);
  // Gerencia, con su propia IP: no gasta las 5 entradas por minuto de preparar.setup.ts.
  const g = await (await browser.newContext({ ...devices['Desktop Chrome'], baseURL: PANEL_URL, extraHTTPHeaders: { 'x-real-ip': '10.50.0.1' } })).newPage();
  await g.goto('/entrar');
  await g.locator('#email').fill('ximena@prueba.mx');
  await g.locator('#password').fill('prueba-e2e-123');
  await g.getByRole('button', { name: 'Entrar' }).click();
  await expect(g).toHaveURL(/\/panel/, { timeout: 60_000 });
  const fondo = async (doc: string, parte: string, agrega: string) => {
    await g.goto(`/panel/ajustes/textos/${doc}?parte=${encodeURIComponent(parte)}`);
    // La caja es un contenteditable (role=textbox): se escribe al final con el teclado.
    const caja = g.getByRole('textbox', { name: 'Texto', exact: true });
    await caja.click();
    await g.keyboard.press('Control+End');
    await g.keyboard.press('Enter');
    await g.keyboard.type(agrega);
    await g.getByRole('button', { name: 'Guardar los cambios' }).click();
    const hoja = g.getByRole('dialog', { name: '¿Qué tanto cambió?' });
    await hoja.getByRole('radio', { name: /Es un cambio de fondo/ }).click();
    await hoja.getByRole('button', { name: 'Guardar y pedirles que acepten' }).click();
    await expect(g.getByText('Listo. Se les pedirá aceptarlos al entrar.')).toBeVisible();
  };

  // Lía entra y elige lugar.
  const a = await (await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, baseURL: ALUMNA_URL, deviceScaleFactor: 1 })).newPage();
  await visit(a, '/entrar');
  await pedirCodigo(a, 'textos-reserva@prueba.mx');
  await escribirCodigo(a);
  await expect(a.getByRole('heading', { name: 'Escribe tu código.' })).toBeHidden({ timeout: 45_000 });
  // Entrar recarga la página (`location.assign`): con el horario aún sin compilar, tocar el día antes de que React tome
  // la página se perdía y el día no quedaba elegido. Se espera la página nueva y a React.
  await a.waitForURL((u) => !u.pathname.startsWith('/entrar'));
  await ready(a);
  const clase = await abrirUnaClase(a, 1);
  await expect(a.getByRole('dialog').getByRole('heading', { name: /Elige tu lugar/ })).toBeVisible();

  await fondo('terminos', 'Paquetes', 'Una regla nueva de los paquetes.');
  // Nadie la saca mientras elige.
  await a.waitForTimeout(3000);
  await expect(a).toHaveURL(clase);
  await expect(a.getByRole('dialog').getByRole('heading', { name: /Elige tu lugar/ })).toBeVisible();
  // Al reservar el servidor no la deja y la lleva a /textos, con la clase para volver.
  await reservarUnLugar(a);
  await expect(a).toHaveURL((u) => u.pathname === '/textos' && u.searchParams.get('volver') === new URL(clase).pathname);
  await expect(a.getByRole('heading', { level: 1, name: 'Cambiamos nuestros términos' })).toBeVisible();
  await expect(a.getByRole('region', { name: 'Términos y condiciones' }).getByRole('listitem')).toHaveText(['Paquetes']);

  // Otro cambio mientras lee.
  await fondo('terminos', 'Reservaciones', 'Una regla nueva de las reservaciones.');
  await a.getByRole('button', { name: 'Acepto', exact: true }).click();
  await expect(a.locator('#textos-error')).toHaveText('Mientras lo leías cambiamos algo más. Revísalo otra vez.');
  await expect(a.getByRole('region', { name: 'Términos y condiciones' }).getByRole('listitem')).toHaveText(['Paquetes', 'Reservaciones']);
  await a.getByRole('button', { name: 'Acepto', exact: true }).click();
  await expect(a).toHaveURL(clase);
  await expect(a.getByText('Gracias, Lía. Ya puedes seguir.')).toBeVisible();
  if (process.env.CAPTURAS) await fotoFija(a, 'fidelidad/alumna/celular/textos-listo.png');
  // Ahora sí reserva.
  await reservarUnLugar(a);
  await expect(a).toHaveURL(/\/clase\/[0-9a-f-]{36}\/hecha$/);

  // La parte de Privacidad vuelve cuando el Aviso de privacidad tenga dibujo aprobado y se pueda editar.
});

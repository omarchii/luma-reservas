import { expect, test } from '@playwright/test';
import { ALUMNA, ANCHOS, esComputadora, revisarAccesibilidad, textosDe, visit } from './alumna-helpers';

// D2 (`textos6`): aceptar los textos que cambiaron de fondo. Seis alumnas propias (scripts/e2e-prepare.ts): las demás de
// prueba aceptaron la versión vigente y no pasan por /textos (la última prueba lo cuida con Sofía).

// Sus alumnas no se crean con CAPTURAS solo (la red): ver TEXTOS_DATOS en scripts/e2e-prepare.ts.
test.skip(!!process.env.CAPTURAS && !process.env.CAPTURAS_AJUSTES, 'Sin las alumnas de /textos');

const ACCION = (r: { method(): string; headers(): Record<string, string> }) => r.method() === 'POST' && !!r.headers()['next-action'];

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Aceptar los textos (${ancho})`, () => {
    test.beforeEach(async ({}, info) => test.skip(info.project.name !== proyecto, 'Una vez por ancho'));

    test.describe('dos textos', () => {
      test.use({ storageState: textosDe('dos', ancho) });

      test('el desvío guarda a dónde iba; título, tarjetas y sin lista para lo que solo quitó secciones', async ({ page }) => {
        await visit(page, '/mis-clases');
        await expect(page).toHaveURL(/\/textos\?volver=%2Fmis-clases$/);
        await expect(page.getByRole('heading', { level: 1, name: 'Cambiamos dos de nuestros textos' })).toBeVisible();
        const ter = page.getByRole('region', { name: 'Términos y condiciones' });
        await expect(ter.getByText('Qué partes cambiaron')).toBeVisible();
        await expect(ter.getByRole('listitem')).toHaveText(['Política de Cancelación', 'Paquetes']);
        const pri = page.getByRole('region', { name: 'Aviso de privacidad' });
        await expect(pri.getByText('Vale desde el 20 de noviembre de 2026')).toBeVisible();
        await expect(pri.getByText('Qué partes cambiaron')).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Acepto los dos' })).toBeVisible();
        await expect(page.getByText('Tus clases reservadas siguen en pie.')).toBeVisible();
        // El saludo solo en computadora (spec 3).
        await expect(page.getByText('Hola, Inés. Antes de seguir, léelos y dinos si estás de acuerdo.')).toBeVisible({ visible: esComputadora(page) });
        // Sin menú de la app: está fuera del armazón.
        await expect(page.getByRole('navigation')).toHaveCount(0);
        await revisarAccesibilidad(page);
      });

      test('«Leer el texto completo» marca lo que cambió; solo la ✕ la cierra (sin «Cerrar» abajo) y Esc', async ({ page }) => {
        await visit(page, '/textos');
        const leer = page.getByRole('region', { name: 'Términos y condiciones' }).getByRole('button', { name: 'Leer el texto completo' });
        await leer.click();
        const hoja = page.getByRole('dialog', { name: 'Términos y condiciones' });
        await expect(hoja.getByText('Vale desde el 1 de diciembre de 2026')).toBeVisible();
        await expect(hoja.getByRole('heading', { name: /^Política de Cancelación/ })).toContainText('Cambió');
        await expect(hoja.getByRole('heading', { name: /^Reservaciones/ })).not.toContainText('Cambió');
        // D-67: solo enseña. Una sola salida a la vista, la ✕ de arriba.
        await expect(hoja.getByRole('button', { name: 'Cerrar' })).toHaveCount(1);
        // D-64: en celular nunca toda la pantalla (85 %).
        if (!esComputadora(page)) expect((await hoja.boundingBox())!.height).toBeLessThanOrEqual(Math.floor(844 * 0.85) + 1);
        await revisarAccesibilidad(page);
        await hoja.getByRole('button', { name: 'Cerrar' }).click();
        await expect(hoja).toBeHidden();
        await leer.focus();
        await page.keyboard.press('Enter');
        await expect(hoja).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(hoja).toBeHidden();
      });

      test('«Escríbenos» siempre; «Ahora no» pregunta sin ✕ y «Regresar a leerlos» se queda', async ({ page }) => {
        await visit(page, '/textos');
        const esc = page.getByRole('link', { name: 'Escríbenos' });
        await expect(esc).toHaveAttribute('href', /^(https:\/\/wa\.me\/|mailto:|tel:)/);
        await page.getByRole('button', { name: 'Ahora no' }).click();
        const hoja = page.getByRole('dialog', { name: '¿Salir por ahora?' });
        // D-64: en celular, un solo renglón de apoyo, y es lo que dice el lector; en tableta y computadora, los tres del
        // dibujo (bloque 14, C5). El teléfono también se mira a 768 (tableta).
        const renglones = async (ventana: boolean) => {
          await expect(hoja.getByText('Tus clases reservadas siguen en pie.')).toBeVisible();
          await expect(hoja.getByText('Para seguir usando tu app necesitamos que los aceptes.')).toBeVisible({ visible: ventana });
          await expect(hoja.getByText('Al volver a entrar te los enseñamos otra vez.')).toBeVisible({ visible: ventana });
          await expect(hoja).toHaveAccessibleDescription(ventana ? 'Para seguir usando tu app necesitamos que los aceptes.' : 'Tus clases reservadas siguen en pie.');
        };
        await renglones(esComputadora(page));
        // D-67: trae su negación, va sin ✕.
        await expect(hoja.getByRole('button', { name: 'Cerrar' })).toHaveCount(0);
        await revisarAccesibilidad(page);
        // El botón que se toca se va: el foco pasa a «Saliendo…» y, con el error, a «Salir de mi cuenta».
        let soltar = () => {};
        const suelta = new Promise<void>((r) => (soltar = r));
        await page.route('**/api/alumna/auth/**', async (route) => {
          await suelta;
          await route.abort();
        });
        await hoja.getByRole('button', { name: 'Salir de mi cuenta' }).click();
        await expect(hoja.getByRole('button', { name: 'Saliendo…' })).toBeFocused();
        soltar();
        await expect(hoja.getByRole('alert')).toHaveText('No pudimos cerrar tu sesión. Revisa tu internet y vuelve a intentar.');
        await expect(hoja.getByRole('button', { name: 'Salir de mi cuenta' })).toBeFocused();
        await page.unrouteAll({ behavior: 'ignoreErrors' });
        if (!esComputadora(page)) {
          await page.setViewportSize({ width: 768, height: 1024 });
          await page.reload();
          await page.getByRole('button', { name: 'Ahora no' }).click();
          await renglones(true);
        }
        await hoja.getByRole('button', { name: 'Regresar a leerlos' }).click();
        await expect(hoja).toBeHidden();
        await expect(page).toHaveURL(/\/textos/);
      });

      test('cargando y no se pudo cargar, con salida; «Intentar de nuevo» carga', async ({ page }) => {
        // Toda lectura se corta mientras `cortar` (en desarrollo, React lee dos veces al montar: StrictMode).
        let cortar = true;
        await page.route('**/textos**', async (route) => {
          if (!ACCION(route.request()) || !cortar) return route.continue();
          await new Promise((r) => setTimeout(r, 1500));
          await route.abort();
        });
        await visit(page, '/textos');
        // Como el dibujo: «Cargando…» a la vista y sin ligas.
        await expect(page.getByRole('status').filter({ hasText: 'Cargando…' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Ahora no' })).toHaveCount(0);
        await expect(page.getByRole('heading', { name: 'No pudimos cargar los textos' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Ahora no' })).toBeVisible();
        cortar = false;
        await page.getByRole('button', { name: 'Intentar de nuevo' }).click();
        await expect(page.getByRole('heading', { level: 1, name: 'Cambiamos dos de nuestros textos' })).toBeVisible();
      });

      test('sin internet al aceptar: el error toma el lugar de «Tus clases…» y se queda aquí', async ({ page }) => {
        await visit(page, '/textos');
        await expect(page.getByRole('button', { name: 'Acepto los dos' })).toBeVisible();
        await page.route('**/textos**', (route) => (ACCION(route.request()) ? route.abort() : route.continue()));
        await page.getByRole('button', { name: 'Acepto los dos' }).click();
        // `filter`: Next pone su propio `role="alert"` vacío (el que anuncia el cambio de página).
        await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toHaveText('No se pudo guardar. Revisa tu internet y vuelve a intentar.');
        await expect(page.getByRole('button', { name: 'Acepto los dos' })).toHaveAccessibleDescription('No se pudo guardar. Revisa tu internet y vuelve a intentar.');
        await expect(page.getByText('Tus clases reservadas siguen en pie.')).toHaveCount(0);
        await expect(page).toHaveURL(/\/textos/);
      });

      test('salir de su cuenta (la última: deja la sesión sin valor)', async ({ page }) => {
        await visit(page, '/textos');
        await page.getByRole('button', { name: 'Ahora no' }).click();
        await page.getByRole('dialog', { name: '¿Salir por ahora?' }).getByRole('button', { name: 'Salir de mi cuenta' }).click();
        await expect(page).toHaveURL(/reservas\.localhost:\d+\/$/);
        // Sin sesión, a Entrar con a dónde iba.
        await visit(page, '/textos?volver=%2Fmis-clases');
        await expect(page).toHaveURL(/\/entrar\?volver=%2Fmis-clases$/);
      });
    });

    test.describe('un texto', () => {
      test.use({ storageState: textosDe('uno', ancho) });
      test('«Acepto»; con el tabulador se llega a todo, en orden; con un `volver` de otro sitio, acepta y va al horario', async ({ page }) => {
        await visit(page, '/');
        await expect(page).toHaveURL(/\/textos$/);
        await expect(page.getByRole('heading', { level: 1, name: 'Cambiamos nuestros términos' })).toBeVisible();
        const enOrden = [
          page.getByRole('button', { name: 'Leer el texto completo' }),
          page.getByRole('button', { name: 'Acepto', exact: true }),
          page.getByRole('link', { name: 'Escríbenos' }),
          page.getByRole('button', { name: 'Ahora no' }),
        ];
        for (const destino of enOrden) {
          for (let i = 0; i < 12 && !(await destino.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
          await expect(destino).toBeFocused();
        }
        // Una dirección de otro sitio (o de vuelta a /textos) no saca de la app ni hace bucle: al aceptar, al horario.
        await visit(page, '/textos?volver=https%3A%2F%2Fotro.mx');
        await page.getByRole('button', { name: 'Acepto', exact: true }).click();
        await expect(page).toHaveURL(/^http:\/\/reservas\.localhost:\d+\/$/);
        await visit(page, '/textos?volver=%2Ftextos');
        await expect(page).toHaveURL(/^http:\/\/reservas\.localhost:\d+\/$/);
      });
    });

    test.describe('acepta', () => {
      test.use({ storageState: textosDe('acepta', ancho) });
      test('«Mientras lo leías…» y luego acepta y regresa a donde iba con «Gracias…»', async ({ page }) => {
        await visit(page, '/mis-clases');
        await expect(page).toHaveURL(/\/textos\?volver=%2Fmis-clases$/);
        // Otro cambio mientras leía: la versión que manda ya no es la vigente (una vez).
        let cambiada = false;
        await page.route('**/textos**', async (route) => {
          const req = route.request();
          const cuerpo = req.postData() ?? '';
          if (!ACCION(req) || cambiada || !cuerpo.includes('"version"')) return route.continue();
          cambiada = true;
          await route.continue({ postData: cuerpo.replace(/"version":"[^"]*"/, '"version":"2026-01-01"') });
        });
        await page.getByRole('button', { name: 'Acepto', exact: true }).click();
        await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toHaveText('Mientras lo leías cambiamos algo más. Revísalo otra vez.');
        await page.getByRole('button', { name: 'Acepto', exact: true }).click();
        await expect(page).toHaveURL(/\/mis-clases$/);
        await expect(page.getByText('Gracias, Rocío. Ya puedes seguir.')).toBeVisible();
        // Ya no la desvía.
        await visit(page, '/textos');
        await expect(page).not.toHaveURL(/\/textos/);
        await visit(page, '/mis-clases');
        await expect(page).toHaveURL(/\/mis-clases$/);
      });
    });

    test.describe('sin nada pendiente', () => {
      test.use({ storageState: ALUMNA }); // Sofía (alumna.setup.ts)
      test('no pasa por /textos; /textos regresa a donde iba', async ({ page }) => {
        await visit(page, '/mis-clases');
        await expect(page).toHaveURL(/\/mis-clases$/);
        await visit(page, '/textos?volver=%2Fmis-clases');
        await expect(page).toHaveURL(/\/mis-clases$/);
      });
    });
  });
}

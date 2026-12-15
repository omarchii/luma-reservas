import { expect, test, type Page, type Route } from '@playwright/test';
import { ALUMNA, ANCHOS, esComputadora, textosDe, visit } from './alumna-helpers';
import { fotoFija } from './capturas-comun';

// Capturas de «Aceptar los textos» (D2; bloque 14, parte C), para compararlas con el dibujo (`p14-c-pantallas.html`, pantallas
// p14ca a p14cg). Solo con CAPTURAS=1 y CAPTURAS_AJUSTES=1. Quedan en fidelidad/b14-c/<estado>-<ancho>-app.png (no va a git),
// junto a las del dibujo (<estado>-<ancho>-dibujo.png). Solo miran: nada se acepta ni se sale de verdad. Con
// CAPTURAS_ESCENA_AJUSTES=1 los datos son los del dibujo (Sofía, «Cancelaciones», «Vigencia de los paquetes», Privacidad con su
// lista, «Vale desde el 9 de diciembre»). Sus sesiones: `textosDe(…)` (con `pnpm fotos` entran solas).
// Lo que los datos no traen se arma en el navegador, sin tocar la app: solo Privacidad (C2), las
// tarjetas sin partes que nombrar (C3), «Mientras lo leías…» (C4, la versión que manda «Acepto» se cambia), «Saliendo…» y no
// se pudo salir (C5, la salida se detiene o se corta). Sin contacto del estudio (C2) se quita su ajuste en la base de
// pruebas y se devuelve (`sinContacto`). «Gracias, Sofía…» (C7) se deja como lo deja «Acepto» y se abre Reservar.
// Celular a 390 × 844 y tableta a 600 × 960, 768 × 1024 y 1023 × 768 (proyecto del teléfono); computadora a 1024, 1280 y 1440.
test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_AJUSTES, 'Solo con CAPTURAS=1 y CAPTURAS_AJUSTES=1');
test.setTimeout(420_000);
test.use({ deviceScaleFactor: 1 });

type Medida = [number, number];
const ACCION = (r: { method(): string; headers(): Record<string, string> }) => r.method() === 'POST' && !!r.headers()['next-action'];
const TEL: Medida[] = [[390, 844], [600, 960], [768, 1024], [1023, 768]];
const COMPU: Medida[] = [[1024, 768], [1280, 800], [1440, 900]];
const anchos = (page: Page, solo?: number[]) => (esComputadora(page) ? COMPU : TEL).filter(([w]) => !solo || solo.includes(w));
const SIN_CUERPO = /^(content-encoding|content-length|transfer-encoding)$/i;

async function foto(page: Page, w: number, nombre: string) {
  await page.mouse.move(0, 0);
  await page.waitForTimeout(700);
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished.catch(() => undefined))));
  await fotoFija(page, `fidelidad/b14-c/${nombre}-${w}-app.png`);
}

async function cadaAncho(page: Page, hacer: (w: number) => Promise<void>, solo?: number[]) {
  for (const [w, h] of anchos(page, solo)) {
    await page.setViewportSize({ width: w, height: h });
    await hacer(w);
  }
}

/**
 * Contesta con lo del servidor, cambiado: los encabezados sin los del cuerpo (ya se leyó descomprimido). Desde Node
 * `reservas.localhost` no existe (el navegador lo resuelve con sus reglas): se pide a 127.0.0.1 con el `Host` de la alumna.
 */
async function contestar(route: Route, cambiar: (cuerpo: string) => string) {
  const req = route.request();
  const url = new URL(req.url());
  const host = url.host;
  url.hostname = '127.0.0.1';
  const r = await route.fetch({ url: url.toString(), headers: { ...req.headers(), host } });
  const headers = Object.fromEntries(Object.entries(r.headers()).filter(([k]) => !SIN_CUERPO.test(k)));
  await route.fulfill({ status: r.status(), headers, body: cambiar(await r.text()) });
}

type Datos = { pendientes: { documento: string; partes: string[]; sinPartes: string | null }[] };
/** La lectura de lo pendiente (la acción sin «version»), cambiada en el renglón que la trae. */
async function retocar(page: Page, cambiar: (d: Datos) => void) {
  await page.route('**/textos**', async (route) => {
    const req = route.request();
    if (!ACCION(req) || (req.postData() ?? '').includes('"version"')) return route.continue();
    await contestar(route, (cuerpo) =>
      cuerpo
        .split('\n')
        .map((l) => {
          const i = l.indexOf(':');
          try {
            const v = JSON.parse(l.slice(i + 1)) as { data?: Datos };
            if (!v?.data?.pendientes) return l;
            cambiar(v.data);
            return l.slice(0, i + 1) + JSON.stringify(v);
          } catch {
            return l;
          }
        })
        .join('\n'),
    );
  });
}

/**
 * Sin WhatsApp, correo ni teléfono del estudio (C2): se quita su ajuste «contacto» en la base de pruebas (solo existe con
 * E2E=1, src/app/api/pruebas/contacto) y se devuelve al terminar, pase lo que pase. Las pruebas van de una en una (workers: 1).
 */
async function sinContacto(page: Page, mientras: () => Promise<void>) {
  const url = `http://localhost:${process.env.E2E_PORT ?? '3100'}/api/pruebas/contacto`;
  const quitado = await page.request.delete(url);
  expect(quitado.ok()).toBe(true);
  const { antes } = (await quitado.json()) as { antes: unknown };
  try {
    await mientras();
  } finally {
    expect((await page.request.put(url, { data: { antes } })).ok()).toBe(true);
  }
}

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`textos (${ancho})`, () => {
    test.beforeEach(async ({}, info) => test.skip(info.project.name !== proyecto, 'Una vez por ancho'));

    test.describe('un texto', () => {
      test.use({ storageState: textosDe('uno', ancho) });
      test('uno, leer, salir, saliendo, no se pudo salir, error, guardando y cambió algo más', async ({ page }) => {
        await cadaAncho(page, async (w) => {
          await visit(page, '/textos');
          const acepto = page.getByRole('button', { name: 'Acepto', exact: true });
          await expect(acepto).toBeVisible();
          await foto(page, w, 'uno');
          await page.getByRole('button', { name: 'Leer el texto completo' }).click();
          await expect(page.getByRole('dialog')).toBeVisible();
          await foto(page, w, 'leer');
          await page.keyboard.press('Escape');
          await expect(page.getByRole('dialog')).toBeHidden();
          await page.getByRole('button', { name: 'Ahora no' }).click();
          await expect(page.getByRole('dialog')).toBeVisible();
          await foto(page, w, 'salir');
          await page.getByRole('button', { name: 'Regresar a leerlos' }).click();
          await expect(page.getByRole('dialog')).toBeHidden();
          await page.route('**/textos**', (route) => (ACCION(route.request()) ? route.abort() : route.continue()));
          await acepto.click();
          await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toBeVisible();
          await foto(page, w, 'error');
          await page.unrouteAll();
          // Guardando: «Acepto» espera hasta después de la foto y luego se corta (nunca llega al servidor: no se acepta).
          const sueltas: (() => void)[] = [];
          await page.route('**/textos**', async (route) => {
            if (!ACCION(route.request())) return route.continue();
            await new Promise<void>((r) => sueltas.push(r));
            await route.abort();
          });
          await acepto.click();
          await expect(page.getByText('Guardando…')).toBeVisible();
          await foto(page, w, 'guardando');
          for (const suelta of sueltas) suelta();
          await expect(page.getByText('Guardando…')).toBeHidden();
          await page.unrouteAll();
          // Cambió algo más mientras leía: la versión que manda «Acepto» ya no es la vigente (el servidor no acepta).
          await page.route('**/textos**', async (route) => {
            const req = route.request();
            const cuerpo = req.postData() ?? '';
            if (!ACCION(req) || !cuerpo.includes('"version"')) return route.continue();
            await route.continue({ postData: cuerpo.replace(/"version":"[^"]*"/, '"version":"2026-01-01"') });
          });
          await acepto.click();
          await expect(page.getByRole('alert').filter({ hasText: /Mientras lo leías/ })).toBeVisible();
          await foto(page, w, 'cambio');
          await page.unrouteAll();
        });
      });

      test('«¿Salir por ahora?»: saliendo y no se pudo salir', async ({ page }) => {
        await cadaAncho(
          page,
          async (w) => {
            await visit(page, '/textos');
            await page.getByRole('button', { name: 'Ahora no' }).click();
            const hoja = page.getByRole('dialog', { name: '¿Salir por ahora?' });
            // La salida espera hasta después de la foto de «Saliendo…» y luego se corta: no se sale de verdad.
            const sueltas: (() => void)[] = [];
            await page.route('**/api/alumna/auth/**', async (route) => {
              await new Promise<void>((r) => sueltas.push(r));
              await route.abort();
            });
            await hoja.getByRole('button', { name: 'Salir de mi cuenta' }).click();
            await expect(hoja.getByText('Saliendo…')).toBeVisible();
            await foto(page, w, 'saliendo');
            for (const suelta of sueltas) suelta();
            await expect(hoja.getByRole('alert')).toBeVisible();
            await foto(page, w, 'salirerr');
            await page.unrouteAll();
          },
          [390, 600, 768, 1023, 1024, 1280],
        );
      });

      test('sin partes que nombrar: quitó partes o solo cambió el orden (C3)', async ({ page }) => {
        let que = 'quito';
        await retocar(page, (d) => d.pendientes.forEach((p) => Object.assign(p, { partes: [], sinPartes: que })));
        await cadaAncho(
          page,
          async (w) => {
            que = 'quito';
            await visit(page, '/textos');
            await expect(page.getByText('Quitamos algunas partes. Lo demás sigue igual.')).toBeVisible();
            await foto(page, w, 'quita');
            que = 'orden';
            await visit(page, '/textos');
            await expect(page.getByText('Cambiamos el orden de algunas partes. El texto es el mismo.')).toBeVisible();
            await foto(page, w, 'orden');
          },
          [390, 768, 1024, 1280],
        );
      });
    });

    test.describe('dos textos', () => {
      test.use({ storageState: textosDe('dos', ancho) });
      test('dos, leer Privacidad, cargando y no se pudo cargar', async ({ page }) => {
        await cadaAncho(page, async (w) => {
          await visit(page, '/textos');
          await expect(page.getByRole('button', { name: 'Acepto los dos' })).toBeVisible();
          await foto(page, w, 'dos');
          if (w === 390) {
            await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
            await foto(page, w, 'dos-abajo');
            await page.evaluate(() => window.scrollTo(0, 0));
          }
          // A 1280 el dibujo la abre sobre un solo texto: esa foto sale de «solo Privacidad» (abajo).
          if (w !== 1280) {
            await page.getByRole('region', { name: 'Aviso de privacidad' }).getByRole('button', { name: 'Leer el texto completo' }).click();
            await expect(page.getByRole('dialog')).toBeVisible();
            await foto(page, w, 'leer-pri');
            await page.keyboard.press('Escape');
            await expect(page.getByRole('dialog')).toBeHidden();
          }
          // Cargando: las lecturas no contestan mientras se toma la foto. En desarrollo React lee dos veces al montar y Next
          // manda las acciones una tras otra: ya sueltas, las que siguen se cortan de una vez.
          const sueltas: (() => void)[] = [];
          let soltar = false;
          await page.route('**/textos**', async (route) => {
            if (!ACCION(route.request())) return route.continue();
            if (!soltar) await new Promise<void>((r) => sueltas.push(r));
            await route.abort();
          });
          await visit(page, '/textos');
          await expect(page.getByText('Cargando…')).toBeVisible();
          await foto(page, w, 'carga');
          soltar = true;
          for (const suelta of sueltas) suelta();
          await expect(page.getByRole('heading', { name: 'No pudimos cargar los textos' })).toBeVisible();
          await foto(page, w, 'nocarga');
          await page.getByRole('button', { name: 'Ahora no' }).click();
          await expect(page.getByRole('dialog', { name: '¿Salir por ahora?' })).toBeVisible();
          if (w === 390 || w === 1280) await foto(page, w, 'nocarga-salir');
          await page.unrouteAll();
        });
      });

      test('solo Privacidad, con y sin contacto del estudio (C2); los dos sin partes, por orden (C3)', async ({ page }) => {
        let que: 'pri' | 'orden' = 'pri';
        await retocar(page, (d) => {
          if (que === 'pri') d.pendientes = d.pendientes.filter((p) => p.documento === 'privacidad');
          else d.pendientes.forEach((p) => Object.assign(p, { partes: [], sinPartes: 'orden' }));
        });
        await cadaAncho(page, async (w) => {
          que = 'pri';
          await visit(page, '/textos');
          await expect(page.getByRole('heading', { level: 1, name: 'Cambiamos nuestro aviso de privacidad' })).toBeVisible();
          await foto(page, w, 'privacidad');
          if (w === 1280) {
            await page.getByRole('button', { name: 'Leer el texto completo' }).click();
            await expect(page.getByRole('dialog')).toBeVisible();
            await foto(page, w, 'leer-pri');
            await page.keyboard.press('Escape');
            await expect(page.getByRole('dialog')).toBeHidden();
          }
          await sinContacto(page, async () => {
            await visit(page, '/textos');
            await expect(page.getByRole('heading', { level: 1, name: 'Cambiamos nuestro aviso de privacidad' })).toBeVisible();
            await expect(page.getByRole('link', { name: 'Escríbenos' })).toHaveCount(0);
            await expect(page.getByRole('button', { name: 'Ahora no' })).toBeVisible();
            await foto(page, w, 'sincontacto');
          });
          if (w === 1280 || w === 390) {
            que = 'orden';
            await visit(page, '/textos');
            await expect(page.getByText('Cambiamos el orden de algunas partes. El texto es el mismo.')).toHaveCount(2);
            await foto(page, w, 'orden-dos');
          }
        });
      });
    });

    // «Gracias, Sofía. Ya puedes seguir.» (C7): lo que deja «Acepto» al aceptar (su llave en sessionStorage) y la pantalla a la
    // que regresa, Reservar, con Sofía (sin nada pendiente). No acepta nada: el camino de verdad lo prueba textos.alumna.ts.
    test.describe('gracias', () => {
      test.use({ storageState: ALUMNA });
      test('gracias en todos los anchos', async ({ page }) => {
        await cadaAncho(page, async (w) => {
          await visit(page, '/');
          await page.evaluate(() => sessionStorage.setItem('luma:aviso-textos', 'Gracias, Sofía. Ya puedes seguir.'));
          await visit(page, '/');
          await expect(page.getByText(/^Gracias, Sofía\. Ya puedes seguir\.$/)).toBeVisible();
          // Mientras está (se va a los 6 s: antes de la foto) se apagan, sin tocarse, la pastilla de coach en celular y tableta y
          // las caritas en computadora: con este aviso y el de la contraseña (`data-aviso-llegar`).
          const coach = page.locator('[data-apaga-con-aviso~="llegar"]').filter({ has: page.getByRole('button', { name: /coach/i }) });
          const caritas = page.getByRole('group', { name: 'Elegir coach' });
          await expect(w < 1024 ? coach : caritas).toHaveCount(1);
          await expect(w < 1024 ? coach : caritas).toBeHidden();
          await foto(page, w, 'gracias');
        });
      });
    });
  });
}

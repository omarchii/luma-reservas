import { test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, ratonAfuera, sinReloj } from './capturas-comun';
import { COACH_CLASES, DUENA, datosClases, enClases, visit } from './helpers';

// Las capturas de la semana, para ponerlas junto a `sem-pc` y `sem6` del dibujo. No entran en `pnpm red`.
test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_CLASES, 'Solo con CAPTURAS=1 y CAPTURAS_CLASES=1 (datos de Clases).');
test.setTimeout(240_000);

const SALIDA = 'fidelidad/clases';
const ALTO = { 1024: 768, 1280: 800, 1440: 900 } as const;
const ANCHOS = [1024, 1280, 1440] as const;
type Letra = 'normal' | 'mas-grande';
const mas = (f: string, k: number) => new Date(Date.parse(`${f}T12:00:00Z`) + k * 86_400_000).toISOString().slice(0, 10);
const lunesDe = (f: string) => mas(f, -((new Date(`${f}T12:00:00Z`).getUTCDay() + 6) % 7));

async function foto(page: Page, info: TestInfo, ruta: string, nombre: string, { anchos = ANCHOS, letra = 'normal' }: { anchos?: readonly (typeof ANCHOS)[number][]; letra?: Letra } = {}) {
  // En `telefono` la semana no sale (sigue el día, que ya tiene las suyas).
  if (info.project.name !== 'computadora') return;
  for (const ancho of anchos) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, ruta);
    // La letra es de cada cuenta: aquí solo se cambia en la página.
    await page.evaluate((l) => document.documentElement.setAttribute('data-letra', l), letra);
    await sinReloj(page);
    await quieta(page);
    await ratonAfuera(page);
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, { fullPage: true });
  }
}

test.beforeEach(({}, info) => test.skip(info.project.name !== 'computadora', 'La semana es de computadora.'));

test.describe('la semana · Gerencia', () => {
  test.use({ storageState: DUENA });
  test('estados', async ({ page }, info) => {
    const d = datosClases();
    await foto(page, info, enClases({ semana: d.lunes }), 'semana-esta');
    await foto(page, info, enClases({ semana: mas(d.lunes, 7) }), 'semana-sigue');
    await foto(page, info, enClases({ semana: lunesDe(d.sinAbrir.dia) }), 'semana-sin-abrir');
    await foto(page, info, enClases({ semana: mas(d.lunes, -7) }), 'semana-pasada');
    await foto(page, info, enClases({ semana: mas(d.lunes, -14) }), 'semana-hace-dos');
    // La tarde cerrada (jueves) y el día cerrado (viernes) caen en la misma semana (`lejos` de scripts/e2e-prepare.ts, de lunes a
    // viernes): es una sola foto con los dos. Antes salían dos iguales, `semana-tarde-cerrada` y `semana-dia-cerrado`.
    const tarde = lunesDe(d.cerradoTarde.dia);
    const todo = lunesDe(d.cerradoTodo.dia);
    if (tarde === todo) await foto(page, info, enClases({ semana: tarde }), 'semana-cerrada');
    else {
      await foto(page, info, enClases({ semana: tarde }), 'semana-tarde-cerrada');
      await foto(page, info, enClases({ semana: todo }), 'semana-dia-cerrado');
    }
    await foto(page, info, `${enClases({ semana: d.lunes })}&fallar=semana`, 'semana-error');
  });
  test('con la letra «Más grande»', async ({ page }, info) => {
    const d = datosClases();
    const opciones = { anchos: [1024, 1280], letra: 'mas-grande' } as const;
    await foto(page, info, enClases({ semana: d.lunes }), 'semana-esta-mas-grande', opciones);
    await foto(page, info, enClases({ semana: lunesDe(d.sinAbrir.dia) }), 'semana-sin-abrir-mas-grande', opciones);
    await foto(page, info, enClases({ semana: mas(d.lunes, -7) }), 'semana-pasada-mas-grande', opciones);
  });
});

test.describe('la semana · coach', () => {
  test.use({ storageState: COACH_CLASES });
  test('la suya', async ({ page }, info) => {
    const d = datosClases();
    await foto(page, info, enClases({ semana: d.lunes }), 'semana-coach');
    await foto(page, info, enClases({ semana: mas(d.lunes, -7) }), 'semana-coach-pasada');
  });
});

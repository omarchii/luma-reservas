import { expect, test, type TestInfo } from '@playwright/test';
import { fotoFija } from './capturas-comun';
import { DUENA, visit } from './helpers';

// Capturas de Permisos, lado «Puestos» (plan de Ajustes, B2), para ponerlas junto a `perm7` con `que=puestos` (bloque 7).
// Solo con CAPTURAS=1 y CAPTURAS_PERMISOS=1 (seis puestos: los tres, Redes, Coordinación del estudio y Contabilidad, sin
// nadie) o CAPTURAS_PERMISOS=muchos (diez, uno de 24 letras sin espacios). Cada ancho, también con la letra «Más grande».
test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_PERMISOS, 'Solo con CAPTURAS=1 y CAPTURAS_PERMISOS=1');
const PREFIJO = process.env.CAPTURAS_PERMISOS === 'muchos' ? 'permisos-muchos-puestos' : 'permisos-puestos';
test.setTimeout(240_000);
test.use({ storageState: DUENA });

const ALTO = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 } as const;
type Ancho = keyof typeof ALTO;
const anchosDe = (info: TestInfo): Ancho[] => (info.project.name === 'telefono' ? [390, 768] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);

test('Permisos, «Puestos»', async ({ page }, info) => {
  const menu = (valor: 'abierto' | 'cerrado') => page.context().addCookies([{ name: 'luma_menu', value: valor, url: new URL(page.url()).origin }]);
  const toma = async (ancho: Ancho, nombre: string, letra?: 'mas-grande') => {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, '/panel/usuarios?lado=puestos');
    if (letra) await page.evaluate((l) => void (document.documentElement.dataset.letra = l), letra);
    await expect(page.getByRole('list', { name: 'Puestos' }).getByRole('link').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await fotoFija(page, `fidelidad/ajustes/${ancho}/${nombre}.png`, { fullPage: true });
  };
  await visit(page, '/panel/usuarios?lado=puestos');
  await menu('abierto');
  for (const ancho of anchosDe(info)) {
    await toma(ancho, PREFIJO);
    await toma(ancho, `${PREFIJO}-mas-grande`, 'mas-grande');
  }
  if (info.project.name === 'computadora') {
    // A 1024 con el menú cerrado van de tres en tres (spec, «Cómo se acomoda arriba»).
    await menu('cerrado');
    await toma(1024, `${PREFIJO}-menu-cerrado`);
  }
});

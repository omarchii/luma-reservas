import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { fotoFija } from './capturas-comun';
import { DUENA, visit } from './helpers';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_AJUSTES || !process.env.CAPTURAS_PERSONA, 'Solo con CAPTURAS=1, CAPTURAS_AJUSTES=1 y CAPTURAS_PERSONA=1 (las cuentas de la cuenta de una persona).');
test.use({ storageState: DUENA });
test.setTimeout(240_000);

const ids = () => JSON.parse(readFileSync('tests/e2e/fixtures/cuentas-persona.json', 'utf8')) as Record<string, string>;
const ALTO: Record<number, number> = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
const ANCHOS: Record<string, number[]> = { telefono: [390, 768], computadora: [1024, 1280, 1440] };
const MUESTRA = '/panel/muestrario/su-puesto';

/** `clave`: en la cuenta de esa persona; si no, en la muestra. `elegir`: el puesto que se toca; `pasar`: y se manda. */
const ESTADOS: { nombre: string; clave?: string; muestra?: string; elegir?: string; pasar?: boolean; masGrande?: boolean }[] = [
  { nombre: 'ver', clave: 'dani' },
  { nombre: 'sin-puesto', clave: 'paola' },
  { nombre: 'tres', muestra: '?n=3' },
  { nombre: 'cinco', muestra: '?n=5' },
  { nombre: 'ocho', muestra: '?n=8' },
  { nombre: 'ocho-ultimo', muestra: '?n=8&hoy=p-ventas' },
  { nombre: 'elegido', muestra: '?n=5', elegir: 'Redes' },
  { nombre: 'guardando', muestra: '?n=5&falla=espera', elegir: 'Redes', pasar: true },
  { nombre: 'error', muestra: '?n=5&falla=red', elegir: 'Redes', pasar: true },
  { nombre: 'tres-mas-grande', muestra: '?n=3', masGrande: true },
  { nombre: 'ocho-mas-grande', muestra: '?n=8', masGrande: true },
];

for (const e of ESTADOS) {
  test(`supuesto-${e.nombre}`, async ({ page, isMobile }, info) => {
    for (const ancho of ANCHOS[info.project.name] ?? []) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, e.clave ? `/panel/usuarios/${ids()[e.clave]}` : `${MUESTRA}${e.muestra}`);
      if (e.masGrande) await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
      if (e.clave) await (isMobile ? page.getByRole('dialog') : page.getByRole('main')).getByRole('button', { name: 'Su puesto', exact: true }).click();
      await expect(page.getByRole('radiogroup', { name: 'Puestos' })).toBeVisible();
      if (e.elegir) await page.getByRole('radio', { name: e.elegir }).click();
      if (e.pasar) {
        await page.getByRole('button', { name: `Pasarla a ${e.elegir}` }).click();
        await expect(e.nombre === 'error' ? page.getByRole('dialog').getByRole('alert') : page.getByRole('button', { name: 'Guardando…' })).toBeVisible();
      }
      await page.mouse.move(0, 0); // sin el ratón encima del botón que se tocó
      await fotoFija(page, `fidelidad/ajustes/${ancho}/supuesto-${e.nombre}.png`);
    }
  });
}

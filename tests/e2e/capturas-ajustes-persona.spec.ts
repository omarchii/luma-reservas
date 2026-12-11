import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { fotoFija } from './capturas-comun';
import { DUENA, visit } from './helpers';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_AJUSTES || !process.env.CAPTURAS_PERSONA, 'Solo con CAPTURAS=1, CAPTURAS_AJUSTES=1 y CAPTURAS_PERSONA=1 (las cuentas de la cuenta de una persona).');
test.use({ storageState: DUENA });
test.setTimeout(240_000);

const ids = () => JSON.parse(readFileSync('tests/e2e/fixtures/cuentas-persona.json', 'utf8')) as Record<string, string>;
const ALTO: Record<number, number> = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
const ANCHOS: Record<string, number[]> = { telefono: [390, 768], computadora: [1024, 1280, 1440] };
type Preparar = (page: Page, cel: boolean) => Promise<void>;

/** Toca una acción de «Su cuenta» y espera su hoja (en celular, la de la persona cambia de título). */
const abrir = (accion: string, titulo: RegExp): Preparar => async (page) => {
  await page.getByRole('button', { name: accion, exact: true }).click();
  await expect(page.getByRole('dialog', { name: titulo })).toBeVisible();
};
const aPermisos: Preparar = async (page, cel) => {
  if (cel) await page.getByRole('radio', { name: /^Permisos · / }).click();
};
const sinRed = (page: Page) => page.route('**/panel/usuarios/**', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()));

const ESTADOS: { nombre: string; clave: string; preparar?: Preparar; masGrande?: boolean }[] = [
  { nombre: 'activa', clave: 'dani' },
  { nombre: 'permisos', clave: 'dani', preparar: aPermisos },
  { nombre: 'sin-cambios', clave: 'tere-telefono', preparar: aPermisos },
  { nombre: 'invitada', clave: 'ross' },
  { nombre: 'desactivada', clave: 'andy' },
  { nombre: 'desactivada-permisos', clave: 'andy', preparar: aPermisos },
  { nombre: 'reinvitar', clave: 'bere' },
  { nombre: 'desactivada-sin-puesto', clave: 'nadia' },
  { nombre: 'sin-puesto', clave: 'paola' },
  { nombre: 'tuya', clave: 'yo' },
  {
    nombre: 'tuya-permisos', clave: 'yo',
    preparar: async (page, cel) => {
      await aPermisos(page, cel);
      if (cel) await page.getByRole('button', { name: /^Accesos/ }).click();
      await page.getByText('No te lo puedes quitar a ti').scrollIntoViewIfNeeded();
    },
  },
  { nombre: 'datos', clave: 'dani', preparar: abrir('Su nombre y su correo', /^El nombre y el correo de/) },
  { nombre: 'ficha', clave: 'dani', preparar: abrir('Su ficha del equipo', /^La ficha de/) },
  { nombre: 'desactivar', clave: 'dani', preparar: abrir('Desactivar su cuenta', /^¿Desactivar/) },
  { nombre: 'cancelar', clave: 'ross', preparar: abrir('Cancelar la invitación', /^¿Cancelar/) },
  {
    nombre: 'desactivar-error', clave: 'dani',
    preparar: async (page, cel) => {
      await abrir('Desactivar su cuenta', /^¿Desactivar/)(page, cel);
      await sinRed(page);
      await page.getByRole('button', { name: 'Sí, desactivarla' }).click();
      await expect(page.getByRole('alert').filter({ hasText: 'No se pudo' })).toBeVisible();
    },
  },
  {
    nombre: 'permisos-error', clave: 'dani',
    preparar: async (page, cel) => {
      await aPermisos(page, cel);
      await sinRed(page);
      await page.getByRole('switch', { checked: true }).first().click();
      await expect(page.getByRole('alert').filter({ hasText: 'No se pudo' })).toBeVisible();
    },
  },
  { nombre: 'sin-mandar', clave: 'abril-telefono' },
  { nombre: 'activa-mas-grande', clave: 'dani', masGrande: true },
  { nombre: 'desactivada-mas-grande', clave: 'andy', masGrande: true },
  { nombre: 'permisos-mas-grande', clave: 'dani', masGrande: true, preparar: aPermisos },
  { nombre: 'datos-mas-grande', clave: 'dani', masGrande: true, preparar: abrir('Su nombre y su correo', /^El nombre y el correo de/) },
];

for (const e of ESTADOS) {
  test(`persona-${e.nombre}`, async ({ page, isMobile }, info) => {
    const anchos = ANCHOS[info.project.name] ?? [];
    for (const ancho of anchos) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, `/panel/usuarios/${ids()[e.clave]}`);
      if (isMobile) await expect(page.getByRole('dialog')).toBeVisible();
      if (e.masGrande) await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
      await e.preparar?.(page, isMobile);
      await fotoFija(page, `fidelidad/ajustes/${ancho}/persona-${e.nombre}.png`, { fullPage: !isMobile });
      await page.unroute('**/panel/usuarios/**');
    }
  });
}

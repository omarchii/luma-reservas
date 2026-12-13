import { expect, test } from '@playwright/test';
import { ULTIMAS_KEY } from '../../src/lib/panel/ultimas-alumnas';
import { anchosDe, recorrerPiezas } from './capturas-piezas-comun';
import { DUENA, visit } from './helpers';

// Buscar una alumna (A4 del plan de Hoy y Clases), para ponerla junto al dibujo.
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
// El servidor de desarrollo compila la pantalla la primera vez que se abre.
test.setTimeout(240_000);
test.use({ storageState: DUENA });

const RUTA = '/panel/muestrario/buscar';

test('buscar una alumna: el campo, vacío, la lista, «Vinieron hace poco» y con la letra «Más grande»', async ({ page }, info) => {
  test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
  // Cada visita empieza sin «Vinieron hace poco»: lo que se eligió en el ancho anterior no sale en el siguiente.
  await page.addInitScript((clave) => localStorage.removeItem(clave), ULTIMAS_KEY);
  const hoja = page.getByRole('dialog', { name: 'Buscar una alumna' });
  const campo = hoja.getByRole('searchbox', { name: '¿Para quién?' });
  const sofia = hoja.getByRole('button', { name: /Sofía Martínez/ }).first();
  const abrir = async () => {
    await visit(page, `${RUTA}?abierta=1`);
    // Al abrir, el foco va al campo: se escribe sin tocar nada.
    await expect(campo).toBeFocused();
  };
  const masGrande = () => page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
  await recorrerPiezas(page, info, [
    ['buscar', abrir],
    [
      'buscar-vacio',
      async () => {
        await abrir();
        await campo.fill('zzzzqq');
        await expect(hoja.getByText('No encontramos a nadie con «zzzzqq».')).toBeVisible();
      },
    ],
    [
      'buscar-lista',
      async () => {
        await abrir();
        // Sin importar acentos ni mayúsculas (lo hace el servidor).
        await campo.fill('MÁRT');
        await expect(sofia).toBeVisible();
      },
    ],
    [
      'buscar-hace-poco',
      async () => {
        await abrir();
        await campo.fill('mart');
        await sofia.click();
        await expect(hoja).toBeHidden();
        const boton = page.getByRole('button', { name: 'Buscar una alumna' });
        await boton.click();
        await expect(hoja.getByRole('heading', { name: 'Vinieron hace poco' })).toBeVisible();
        await expect(sofia).toBeVisible();
        // Al cerrar, el foco regresa a lo que abrió la hoja; y se deja abierta para la foto.
        await page.keyboard.press('Escape');
        await expect(hoja).toBeHidden();
        await expect(boton).toBeFocused();
        await boton.click();
        await expect(campo).toBeFocused();
      },
    ],
    [
      'buscar-mas-grande',
      async () => {
        await abrir();
        await masGrande();
        await campo.fill('mart');
        await expect(sofia).toBeVisible();
      },
    ],
    [
      'buscar-estados',
      async () => {
        await visit(page, RUTA);
        await expect(page.getByText('María Fernanda Guadalupe Villavicencio Montemayor')).toBeVisible();
      },
    ],
    [
      'buscar-estados-mas-grande',
      async () => {
        await visit(page, RUTA);
        await masGrande();
        await expect(page.getByText('María Fernanda Guadalupe Villavicencio Montemayor')).toBeVisible();
      },
    ],
  ]);
});

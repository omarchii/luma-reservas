import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, ratonAfuera, sinReloj } from './capturas-comun';
import { DUENA, datosClases, enClases, visit } from './helpers';

// Reservar por una alumna desde una clase, para ponerla junto a `reservar-cel` (p7) y `reservar-pc` (p8) del bloque 1. Nada
// de aquí deja una reserva: «Sin clases» le pregunta al servidor y él dice que no.
test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_CLASES, 'Solo con CAPTURAS=1 y CAPTURAS_CLASES=1 (datos de Clases).');
test.setTimeout(300_000);
test.use({ storageState: DUENA });

const SALIDA = 'fidelidad/clases';
const ALTO: Record<number, number> = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390, 768] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);

test('reservar por una alumna', async ({ page }, info) => {
  const { libre, llena } = datosClases().reservar;
  const hoja = (p: Page) => p.getByRole('dialog', { name: 'Reservar por una alumna' });
  const campo = hoja(page).getByRole('searchbox', { name: '¿Para quién?' });
  const abrir = async () => {
    await page.locator('[data-vista="clase"]').getByRole('button', { name: 'Reservar por una alumna' }).click();
    await expect(campo).toBeFocused();
  };
  const buscar = async (nombre: string) => {
    await abrir();
    await campo.fill(nombre);
    await expect(hoja(page).getByRole('button', { name: new RegExp(`^${nombre} Clases`) })).toBeVisible();
  };
  const con = async (nombre: string) => {
    await buscar(nombre);
    await hoja(page).getByRole('button', { name: new RegExp(`^${nombre} Clases`) }).click();
  };
  const lugar = async (nombre: string) => {
    await con(nombre);
    await hoja(page).getByRole('radio', { name: /, libre$/ }).first().click();
    await expect(hoja(page).getByRole('button', { name: /^Reservar en el lugar \d+$/ })).toBeEnabled();
  };
  const masGrande = () => page.evaluate(() => document.documentElement.setAttribute('data-letra', 'mas-grande'));

  for (const [nombre, clase, hacer] of [
    ['reservar', libre, abrir],
    ['reservar-buscar', libre, () => buscar('Rosa')],
    ['reservar-lugar', libre, () => lugar('Rosa')],
    ['reservar-lugar-mas-grande', libre, () => lugar('Rosa').then(masGrande)],
    [
      'reservar-llena',
      llena,
      async () => {
        await con('Rosa');
        await expect(hoja(page).getByRole('heading', { name: 'Esta clase ya está llena' })).toBeVisible();
      },
    ],
    [
      'reservar-clases',
      llena,
      async () => {
        await con('Rosa');
        await hoja(page).getByRole('button', { name: 'Ver las clases de este día' }).click();
        await expect(page.getByRole('dialog', { name: '¿A qué clase?' }).getByRole('listitem').first()).toBeVisible();
      },
    ],
    [
      'reservar-sin-clases',
      libre,
      async () => {
        await lugar('Nadia');
        await hoja(page).getByRole('button', { name: /^Reservar en el lugar \d+$/ }).click();
        await expect(hoja(page).getByRole('heading', { name: 'A Nadia no le quedan clases para este día' })).toBeVisible();
      },
    ],
    // Caso de dinero 11 (opción A, aprobada el 2026-12-12): con un paquete que ese día no le sirve, sin la venta y con el motivo.
    ...(['Teresa', 'Alma'] as const).map(
      (n) =>
        [
          `reservar-no-sirve-${n === 'Teresa' ? 'pausa' : 'empieza'}`,
          libre,
          async () => {
            await lugar(n);
            await hoja(page).getByRole('button', { name: /^Reservar en el lugar \d+$/ }).click();
            await expect(hoja(page).getByRole('heading', { name: `A ${n} no le quedan clases para este día` })).toBeVisible();
            await expect(hoja(page).getByText(n === 'Teresa' ? 'Su paquete está en pausa; ella puede quitarla desde su app.' : /^Su paquete empieza el /)).toBeVisible();
            await expect(hoja(page).getByRole('button', { name: 'Venderle un paquete' })).toHaveCount(0);
            await expect(hoja(page).getByRole('button', { name: 'Elegir a otra alumna' })).toBeVisible();
          },
        ] as const,
    ),
  ] as const) {
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, enClases({ dia: clase.dia, clase: clase.id }));
      // «Hace poco» guarda a quien se eligió en la foto anterior: cada una empieza sin nadie.
      await page.evaluate(() => localStorage.removeItem('luma_ultimas_alumnas'));
      await hacer();
      await sinReloj(page);
      await quieta(page);
      // Sin `fullPage`: con la página alargada, la hoja del celular bajaría hasta el final.
      await ratonAfuera(page);
      await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`);
    }
  }
});

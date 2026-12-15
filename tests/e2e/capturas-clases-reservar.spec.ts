import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, ratonAfuera, sinReloj } from './capturas-comun';
import { DUENA, RECEPCION, datosClases, enClases, visit } from './helpers';

// Reservar por una alumna desde una clase, para ponerla junto a `reservar-cel` (p7) y `reservar-pc` (p8) del bloque 1. Nada
// de aquí deja una reserva: «Sin clases» le pregunta al servidor y él dice que no.
test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_CLASES, 'Solo con CAPTURAS=1 y CAPTURAS_CLASES=1 (datos de Clases).');
test.setTimeout(300_000);
test.use({ storageState: DUENA });

const SALIDA = 'fidelidad/clases';
const ALTO: Record<number, number> = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390, 768] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);

/** El caso de dinero 11: quién, su foto y el renglón que dice por qué ese día no le sirve su paquete. */
const NO_SIRVE = [
  ['Teresa', 'reservar-no-sirve-pausa', 'Su paquete está en pausa; ella puede quitarla desde su app.'],
  ['Alma', 'reservar-no-sirve-empieza', /^Su paquete empieza el /],
  ['Ilda', 'reservar-no-sirve-ilimitado', 'Su Ilimitado es de una clase por día, y este día ya tiene la suya.'],
] as const;
const motivoDe = (n: string) => NO_SIRVE.find((x) => x[0] === n)![2];
async function noSirve(page: Page, n: string, lugar: (nombre: string) => Promise<void>) {
  const hoja = page.getByRole('dialog', { name: 'Reservar por una alumna' });
  await lugar(n);
  await hoja.getByRole('button', { name: /^Reservar en el lugar \d+$/ }).click();
  await expect(hoja.getByRole('heading', { name: 'Sin clases para este día' })).toBeVisible();
  // El motivo va en el renglón bajo su nombre, no aparte; «Sin clases para este día», solo el título (crítica 1, 2026-12-15).
  await expect(hoja.getByText(motivoDe(n))).toBeVisible();
  await expect(hoja.getByText('Sin clases para este día', { exact: true })).toHaveCount(1);
  await expect(hoja.getByRole('button', { name: 'Vender un paquete', exact: true })).toHaveCount(0);
  // Sin vender, el aviso solo, con la ✕ (crítica 1, 2026-12-15; D-69).
  await expect(hoja.getByRole('button', { name: 'Elegir a otra alumna' })).toHaveCount(0);
  await expect(hoja.getByRole('button', { name: 'Cerrar' })).toBeVisible();
}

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
        await expect(hoja(page).getByRole('heading', { name: 'Sin clases para este día' })).toBeVisible();
      },
    ],
    // Caso de dinero 11 (opción A, aprobada el 2026-12-12): con un paquete que ese día no le sirve, sin la venta y con el motivo.
    ...NO_SIRVE.map(([n, foto]) => [foto, libre, () => noSirve(page, n, lugar)] as const),
  ] as const) {
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, enClases({ dia: clase.dia, clase: clase.id }));
      // «Vinieron hace poco» guarda a quien se eligió en la foto anterior: cada una empieza sin nadie.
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

// El 11 en computadora como lo dibujó el dibujo: con Recepción (su nombre en la orilla). Lo mismo que arriba, otra cuenta.
test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });
  test('el 11 en computadora', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Solo computadora');
    const { libre } = datosClases().reservar;
    const hoja = page.getByRole('dialog', { name: 'Reservar por una alumna' });
    const campo = hoja.getByRole('searchbox', { name: '¿Para quién?' });
    const lugar = async (nombre: string) => {
      await page.locator('[data-vista="clase"]').getByRole('button', { name: 'Reservar por una alumna' }).click();
      await expect(campo).toBeFocused();
      await campo.fill(nombre);
      await hoja.getByRole('button', { name: new RegExp(`^${nombre} Clases`) }).click();
      await hoja.getByRole('radio', { name: /, libre$/ }).first().click();
      await expect(hoja.getByRole('button', { name: /^Reservar en el lugar \d+$/ })).toBeEnabled();
    };
    for (const [n, foto] of NO_SIRVE) {
      for (const ancho of [1024, 1280, 1440]) {
        await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
        await visit(page, enClases({ dia: libre.dia, clase: libre.id }));
        await page.evaluate(() => localStorage.removeItem('luma_ultimas_alumnas'));
        await noSirve(page, n, lugar);
        await sinReloj(page);
        await quieta(page);
        await ratonAfuera(page);
        await fotoFija(page, `${SALIDA}/${ancho}/${foto}-recepcion.png`);
      }
    }
  });
});

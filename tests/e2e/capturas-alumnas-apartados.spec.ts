import { expect, test, type Page, type Request, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, sinReloj } from './capturas-comun';
import { DUENA, SOLO_MIRA, datosAlumnas, enAlumnas, visit } from './helpers';

// Las fotos de lo apartado de Alumnas, grupos A a D (dibujo aprobado el 2026-12-12), para compararlas con el dibujo. Las de
// «Lo que ha pasado» (cargando, error y vacío), la nota pasada, el error de «Corregir sus datos» y la ficha sin paquete las
// saca su tarea (`capturas-alumnas-secciones`, `capturas-alumnas-ficha`): aquí no se repiten.
test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_ALUMNAS, 'Solo con CAPTURAS=1 y CAPTURAS_ALUMNAS=1 (datos de Alumnas).');
test.setTimeout(300_000);

const SALIDA = 'fidelidad/alumnas';
const ALTO: Record<number, number> = { 390: 844, 1024: 768, 1280: 800, 1440: 900 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);
const masGrandeDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390] : info.project.name === 'computadora' ? [1024] : []);
const ficha = (page: Page) => page.locator('[data-vista="ficha"]');
const tarjetaNota = (page: Page) => ficha(page).locator('section[data-seccion="nota"]');
const esAccion = (r: Request) => r.method() === 'POST' && !!r.headers()['next-action'];
const masGrande = (page: Page) => page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
/**
 * La pantalla que no cargó (error.tsx) lanza a propósito, y `next dev` pinta abajo su pastilla «1 Issue» aunque
 * `devIndicators` vaya apagado (es la de los errores, no el indicador). Solo en la foto: se esconde su capa
 * (`nextjs-portal`); la app no cambia y en producción no existe.
 */
const sinAvisoDeNext = (page: Page) => page.addStyleTag({ content: 'nextjs-portal{display:none!important}' });
/**
 * «Guardando»: las acciones se quedan esperando y, tras la foto, se cortan (nunca llegan al servidor: nada se guarda). Una
 * que solo se deja colgada pasa al servidor al quitar la ruta y sí guardaría.
 */
let soltar = () => {};
async function detenerAcciones(page: Page) {
  const espera = new Promise<void>((r) => (soltar = r));
  await page.route('**/*', async (route) => {
    if (!esAccion(route.request())) return route.continue();
    await espera;
    await route.abort();
  });
}

/** Cada ancho: la página, lo que abre y la foto (las hojas y los avisos, con la ventana tal cual: 390 × 844 entera). */
async function fotoCon(page: Page, info: TestInfo, ruta: string, nombre: string, abrir: (pc: boolean) => Promise<void>, anchos = anchosDe(info)) {
  for (const ancho of anchos) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, ruta);
    await abrir(ancho >= 1024);
    await sinReloj(page);
    await quieta(page);
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, { fullPage: !/hoja|guardando|vacia|listo|borrada/.test(nombre) });
    soltar();
    await page.unrouteAll({ behavior: 'wait' });
  }
}

const conFicha = (page: Page) => async () => {
  await expect(ficha(page).getByRole('heading', { level: 2 }).first()).toBeVisible();
};

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });

  test('la ficha: la fila, lo que está por empezar, el ajuste y la pantalla que no cargó', async ({ page }, info) => {
    const d = datosAlumnas();
    await fotoCon(page, info, enAlumnas({ alumna: d.ficha.dosEnFila.id }), 'ficha-fila-dos', conFicha(page));
    await fotoCon(page, info, enAlumnas({ alumna: d.ficha.soloPorEmpezar.id }), 'ficha-solo-por-empezar', conFicha(page));
    await fotoCon(page, info, enAlumnas({ alumna: d.secciones.historial.id }), 'ficha-ajuste', conFicha(page));
    await fotoCon(page, info, `${enAlumnas()}?fallar=pagina`, 'pagina-error', async () => {
      await expect(page.getByRole('heading', { name: 'No pudimos traer a las alumnas' })).toBeVisible();
      await sinAvisoDeNext(page);
      await expect(page.getByRole('button', { name: 'Alumna nueva' }).filter({ visible: true })).toHaveCount(1);
    });
    await fotoCon(page, info, enAlumnas({ alumna: d.ficha.dosEnFila.id }), 'ficha-fila-dos-mas-grande', async () => {
      await conFicha(page)();
      await masGrande(page);
    }, masGrandeDe(info));
    await fotoCon(page, info, `${enAlumnas()}?fallar=pagina`, 'pagina-error-mas-grande', async () => {
      await expect(page.getByRole('heading', { name: 'No pudimos traer a las alumnas' })).toBeVisible();
      await sinAvisoDeNext(page);
      await masGrande(page);
    }, masGrandeDe(info));
  });

  test('la nota y corregir sus datos: vacía, guardando', async ({ page }, info) => {
    const d = datosAlumnas().secciones;
    const hojaNota = page.getByRole('dialog', { name: `Nota de ${d.conNota.nombre}` });
    const abrirNota = async () => {
      await tarjetaNota(page).getByRole('button', { name: 'Cambiar la nota' }).click();
      await expect(hojaNota).toBeVisible();
    };
    await fotoCon(page, info, enAlumnas({ alumna: d.conNota.id }), 'nota-vacia', async () => {
      await abrirNota();
      await hojaNota.getByLabel('Solo la ve el equipo').fill('');
      await expect(hojaNota.getByRole('button', { name: 'Borrar la nota' })).toBeVisible();
    });
    await fotoCon(page, info, enAlumnas({ alumna: d.conNota.id }), 'nota-vacia-mas-grande', async () => {
      await masGrande(page);
      await abrirNota();
      await hojaNota.getByLabel('Solo la ve el equipo').fill('');
    }, masGrandeDe(info));
    // Guardando: la acción se queda esperando (no llega al servidor: nada se guarda).
    await fotoCon(page, info, enAlumnas({ alumna: d.conNota.id }), 'nota-guardando', async () => {
      await abrirNota();
      await hojaNota.getByLabel('Solo la ve el equipo').fill(`${d.conNota.nota} Llega con diez minutos de sobra.`);
      await detenerAcciones(page);
      await hojaNota.getByRole('button', { name: 'Guardar la nota' }).click();
      await expect(hojaNota.getByRole('button', { name: 'Guardando…' })).toBeVisible();
    });
    const hojaDatos = page.getByRole('dialog', { name: 'Corregir sus datos' });
    await fotoCon(page, info, enAlumnas({ alumna: d.datos.id }), 'datos-guardando', async () => {
      await ficha(page).getByRole('button', { name: /^Sus datos/ }).click();
      await ficha(page).getByRole('button', { name: 'Corregir sus datos' }).click();
      await hojaDatos.getByLabel('Apellido', { exact: true }).fill(`${d.datos.apellido}s`);
      await detenerAcciones(page);
      await hojaDatos.getByRole('button', { name: 'Guardar', exact: true }).click();
      await expect(hojaDatos.getByRole('button', { name: 'Guardando…' })).toBeVisible();
    });
  });

  test.describe('lo que guarda (y se deja como estaba)', () => {
    test.describe.configure({ retries: 0 });

    test('los dos «Listo» de la nota y el de corregir sus datos', async ({ page }, info) => {
      const d = datosAlumnas().secciones;
      // Nora (la nota que escribe la 8): se escribe y se borra en cada ancho; queda sin nota, como estaba.
      const hoja = page.getByRole('dialog', { name: `Nota de ${d.nota.nombre}` });
      for (const ancho of anchosDe(info)) {
        await fotoCon(page, info, enAlumnas({ alumna: d.nota.id }), 'nota-listo', async () => {
          await tarjetaNota(page).getByRole('button', { name: 'Escribir una nota' }).click();
          await hoja.getByLabel('Solo la ve el equipo').fill('Prefiere el lugar 3 y llega con diez minutos de sobra.');
          await hoja.getByRole('button', { name: 'Guardar la nota' }).click();
          await expect(page.getByText('Listo. Se guardó la nota.')).toBeVisible();
        }, [ancho]);
        await fotoCon(page, info, enAlumnas({ alumna: d.nota.id }), 'nota-borrada', async () => {
          await tarjetaNota(page).getByRole('button', { name: 'Cambiar la nota' }).click();
          await hoja.getByLabel('Solo la ve el equipo').fill('');
          await hoja.getByRole('button', { name: 'Borrar la nota' }).click();
          await expect(page.getByText('Listo. Se borró la nota.')).toBeVisible();
        }, [ancho]);
      }
      // Sara: se le cambia el apellido y se regresa después de cada foto.
      const hojaDatos = page.getByRole('dialog', { name: 'Corregir sus datos' });
      const corregir = async (apellido: string) => {
        await ficha(page).getByRole('button', { name: 'Corregir sus datos' }).click();
        await hojaDatos.getByLabel('Apellido', { exact: true }).fill(apellido);
        await hojaDatos.getByRole('button', { name: 'Guardar', exact: true }).click();
        await expect(hojaDatos).toBeHidden();
      };
      for (const ancho of anchosDe(info)) {
        await fotoCon(page, info, enAlumnas({ alumna: d.datos.id }), 'datos-listo', async () => {
          await ficha(page).getByRole('button', { name: /^Sus datos/ }).click();
          await corregir(`${d.datos.apellido}s`);
          await expect(page.getByText('Listo. Se guardaron sus datos.')).toBeVisible();
        }, [ancho]);
        await corregir(d.datos.apellido);
      }
    });
  });
});

test.describe('quien no puede devolver ni escribir la nota', () => {
  test.use({ storageState: SOLO_MIRA });

  test('el círculo perdido apagado y la nota sin liga; sin nota, no sale', async ({ page }, info) => {
    const d = datosAlumnas().ficha;
    await fotoCon(page, info, enAlumnas({ alumna: d.completa.id }), 'ficha-perdida-quieta', conFicha(page));
    await fotoCon(page, info, enAlumnas({ alumna: d.sinNada.id }), 'ficha-sin-nota-sin-editar', conFicha(page));
  });
});

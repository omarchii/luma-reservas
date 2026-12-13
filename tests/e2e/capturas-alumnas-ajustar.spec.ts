import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, ratonAfuera, sinReloj } from './capturas-comun';
import { DUENA, datosAlumnas, visit } from './helpers';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_ALUMNAS, 'Solo con CAPTURAS=1 y CAPTURAS_ALUMNAS=1 (datos de Alumnas).');
test.setTimeout(240_000);
const SALIDA = 'fidelidad/alumnas';
const ALTO: Record<number, number> = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390] : info.project.name === 'computadora' ? [768, 1024, 1280, 1440] : []);
const letraGrande = async (p: Page) => p.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
const diaAntes = (fecha: string) => {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

async function foto(page: Page, info: TestInfo, studentId: string, nombre: string, antes?: (p: Page) => Promise<void>, anchos = anchosDe(info), letra = false) {
  for (const ancho of anchos) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, `/panel/alumnas?alumna=${studentId}`);
    if (letra) await letraGrande(page);
    await page.locator('[data-vista="ficha"]').getByRole('button', { name: 'Ajustar', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    if (antes) await antes(page);
    await sinReloj(page);
    await quieta(page);
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`);
  }
}

/** Una más, «+7» y «Cortesía»: lo que enseña el dibujo al tocar (`Dejarle 9 clases, hasta el 21 dic`). */
const conCambios = async (p: Page) => {
  const h = p.getByRole('dialog');
  await h.getByRole('button', { name: 'Darle una clase más' }).click();
  await h.getByRole('radio', { name: '+7' }).click();
  await h.getByRole('radio', { name: 'Cortesía' }).click();
  await ratonAfuera(p);
};

test.describe('ajustar · Gerencia', () => {
  test.use({ storageState: DUENA });
  test('estados', async ({ page }, info) => {
    const d = datosAlumnas().ajustar;
    await foto(page, info, d.studentId, 'ajustar-abre');
    await foto(page, info, d.studentId, 'ajustar-con-cambios', conCambios);
    // El error de la red (estado `error` del dibujo, OPC.ajustar): sin red al tocar el botón, así que no se guarda nada.
    await foto(page, info, d.studentId, 'ajustar-error', async (p) => {
      await conCambios(p);
      const h = p.getByRole('dialog');
      await p.context().setOffline(true);
      await h.getByRole('button', { name: /^Dejarle / }).click();
      await expect(h.getByRole('alert')).toHaveText('No se pudo guardar. Revisa tu internet y vuelve a intentar.');
      await p.context().setOffline(false);
      await ratonAfuera(p);
    });
    // El error del servidor con su campo: la fecha antes de su clase reservada (lo rechaza y no guarda nada).
    await foto(page, info, d.studentId, 'ajustar-error-fecha', async (p) => {
      const h = p.getByRole('dialog');
      await h.getByLabel('Cuándo vence').fill(diaAntes(d.claseReservada));
      await h.getByRole('radio', { name: 'Corrección' }).click();
      await h.getByRole('button', { name: /^Dejarle / }).click();
      await expect(h.getByRole('alert')).toBeVisible();
      await ratonAfuera(p);
    });
  });

  // Lo apartado, grupo F (dibujo aprobado el 2026-12-12). Ninguna guarda.
  test('lo apartado, F: vencido, Ilimitado y el campo de fecha', async ({ page }, info) => {
    const { devolverVencido: mon, ilimitado: luc } = datosAlumnas();
    const h = (p: Page) => p.getByRole('dialog');
    const mas = (p: Page) => h(p).getByRole('button', { name: 'Darle una clase más' }).click();
    const siete = (p: Page) => h(p).getByRole('radio', { name: '+7' }).click();
    await foto(page, info, mon.studentId, 'apartado-f-vencido-abre');
    await foto(page, info, mon.studentId, 'apartado-f-vencido-dias', async (p) => {
      await siete(p);
      await expect(h(p).getByRole('button', { name: 'Falta darle clases' })).toBeDisabled();
      await ratonAfuera(p);
    });
    await foto(page, info, mon.studentId, 'apartado-f-vencido-clases', async (p) => {
      await mas(p);
      await mas(p);
      await expect(h(p).getByRole('button', { name: 'Falta darle días' })).toBeDisabled();
      await ratonAfuera(p);
    });
    await foto(page, info, mon.studentId, 'apartado-f-vencido-todo', async (p) => {
      await mas(p);
      await mas(p);
      await siete(p);
      await h(p).getByRole('radio', { name: 'Cortesía' }).click();
      await expect(h(p).getByRole('button', { name: /^Dejarle 2 clases, hasta el / })).toBeEnabled();
      await ratonAfuera(p);
    });
    await foto(page, info, luc.studentId, 'apartado-f-ilimitado-abre');
    await foto(page, info, luc.studentId, 'apartado-f-ilimitado-mas', async (p) => {
      await siete(p);
      await h(p).getByRole('radio', { name: 'Salud o viaje' }).click();
      await expect(h(p).getByRole('button', { name: /^Dejarlo hasta el / })).toBeEnabled();
      await ratonAfuera(p);
    });
  });

  test('lo apartado, F: si el calendario no abre', async ({ page }, info) => {
    const d = datosAlumnas().ajustar;
    await page.addInitScript(() => {
      HTMLInputElement.prototype.showPicker = () => {
        throw new DOMException('Sin calendario', 'NotAllowedError');
      };
    });
    await foto(page, info, d.studentId, 'apartado-f-campo-fecha', async (p) => {
      const h = p.getByRole('dialog');
      await h.getByRole('button', { name: /^Vence el .+\. Elegir otra fecha$/ }).click();
      await expect(h.getByLabel('Cuándo vence')).toBeVisible();
      // Una fecha escrita en el campo, como el dibujo (la pista se suelta).
      const d30 = new Date(`${d.claseReservada}T12:00:00Z`);
      d30.setUTCDate(d30.getUTCDate() + 41);
      await h.getByLabel('Cuándo vence').fill(d30.toISOString().slice(0, 10));
      await expect(h.getByText(/^vence · era el /)).toBeVisible();
      await h.getByLabel('Cuándo vence').blur(); // como el dibujo: el campo en reposo
      await h.getByRole('radio', { name: 'Salud o viaje' }).click();
      await ratonAfuera(p);
    });
  });

  test('con «Más grande»: 390 y 1024', async ({ page }, info) => {
    const d = datosAlumnas().ajustar;
    const anchos = info.project.name === 'telefono' ? [390] : info.project.name === 'computadora' ? [1024] : [];
    await foto(page, info, d.studentId, 'ajustar-con-cambios-grande', conCambios, anchos, true);
    const { devolverVencido: mon, ilimitado: luc } = datosAlumnas();
    await foto(page, info, mon.studentId, 'apartado-f-vencido-dias-grande', (p) => p.getByRole('dialog').getByRole('radio', { name: '+7' }).click(), anchos, true);
    await foto(page, info, luc.studentId, 'apartado-f-ilimitado-abre-grande', undefined, anchos, true);
  });
});

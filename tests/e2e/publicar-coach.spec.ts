import { rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { SALE_AL_PUBLICAR } from '../../src/components/publish/listo-publicar';
import { COACH, DUENA, inicioListo, visit } from './helpers';

// Mismo archivo que usa publicar.spec: "espera" mantiene la publicación en curso hasta que se borra.
const SIM = path.resolve(__dirname, '../../.publicar-simulado-e2e');

test('la coach no ve la tarjeta de publicación mientras una dueña publica', async ({ browser }) => {
  rmSync(SIM, { force: true });
  const duena = await browser.newContext({ storageState: DUENA });
  const coach = await browser.newContext({ storageState: COACH });
  try {
    const page = await duena.newPage();
    await visit(page, '/panel/estudio');
    await page.getByRole('button', { name: 'Cambiar contacto' }).click();
    const contacto = page.getByRole('dialog', { name: 'Contacto' });
    await contacto.getByLabel('Teléfono').fill(`+52 998 ${String(Date.now()).slice(-7)}`);
    await contacto.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText(`Listo. ${SALE_AL_PUBLICAR}`, { exact: true })).toBeVisible();
    await expect(contacto).toBeHidden();

    writeFileSync(SIM, 'espera');
    await visit(page, '/panel/publicar');
    await page.getByRole('button', { name: /^Publicar \d+ cambios?$/ }).click();
    await expect(page.getByRole('button', { name: 'Publicando…' })).toBeVisible();

    // Control positivo: el Inicio de la dueña, con la publicación en curso, sí trae su tarjeta en «Te esperan».
    const tarjeta = (p: Page) => p.getByRole('region', { name: /^Te esperan/ }).getByRole('listitem').filter({ hasText: /^Hay \d+ cambios? sin publicar en tu página/ });
    const otra = await duena.newPage();
    await visit(otra, '/panel');
    await expect(tarjeta(otra)).toBeVisible({ timeout: 15_000 });
    await otra.close();

    // La coach, en la misma situación, no ve nada; se espera más que un ciclo de consulta (5 s).
    const cp = await coach.newPage();
    await visit(cp, '/panel');
    await inicioListo(cp);
    await expect(cp.getByRole('region', { name: /^Te esperan/ })).toBeVisible();
    await cp.waitForTimeout(6_500);
    await expect(tarjeta(cp)).toHaveCount(0);
    await expect(cp.getByText(/publicando/i)).toHaveCount(0);
    await expect(cp.getByRole('button', { name: /Reintentar/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Publicando…' })).toBeVisible();

    // Deja la publicación terminada para las pruebas siguientes.
    rmSync(SIM, { force: true });
    await expect(page.getByRole('heading', { name: 'Ya va en camino' })).toBeVisible({ timeout: 60_000 });
  } finally {
    rmSync(SIM, { force: true });
    await duena.close();
    await coach.close();
  }
});

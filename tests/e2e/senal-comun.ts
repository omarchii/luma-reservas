import { expect, type Page, type Route } from '@playwright/test';

// La señal al escoger un periodo (ELECCIONES-REP §5), para reportes.spec.ts y reportes-paquetes.spec.ts: el servidor contesta
// cuando la prueba dice, y el reloj de la página solo camina cuando la prueba lo mueve. Así ninguna espera es de verdad.

/** Detiene lo que se le pide al servidor con ese texto en el `?`, y en esa ruta si se dice. */
export async function detener(page: Page, con: string, ruta?: string) {
  const esperan: Route[] = [];
  let suelto = false;
  await page.route(
    (u) => u.search.includes(con) && (!ruta || u.pathname === ruta) && u.searchParams.has('_rsc'),
    (r) => (suelto ? r.continue() : void esperan.push(r)),
  );
  return {
    /** Ya se pidió. */
    llego: () => expect.poll(() => esperan.length).toBeGreaterThan(0),
    soltar: async () => {
      suelto = true;
      // La que Next ya no quiso puede estar cancelada.
      for (const r of esperan.splice(0)) await r.continue().catch(() => undefined);
    },
  };
}

/** El botón del periodo, «Bajar a Excel», el renglón de fechas y lo de abajo, como están. */
export function senal(page: Page) {
  const boton = page.locator('main header button[aria-haspopup="dialog"]').filter({ hasNotText: 'Bajar todo' });
  const contenido = page.locator('main header + div');
  const bajar = page.locator('main header').getByRole('button', { name: 'Bajar a Excel' });
  return {
    boton,
    bajar,
    contenido,
    rueda: boton.locator('.animate-spin'),
    calendario: boton.locator('.lucide-calendar-days'),
    /** El que se ve; al lector se lo dice `estado`. */
    tardando: page.locator('main header .tardando'),
    estado: page.locator('main header').getByRole('status'),
    /** Nada de la espera a la vista. */
    async quieta(dice: string) {
      await expect(boton).toHaveText(dice);
      await expect(boton.locator('.animate-spin')).toHaveCount(0);
      await expect(page.locator('.se-atenua')).toHaveCount(0);
      await expect(contenido).toHaveCSS('opacity', '1');
    },
    /** La rueda y lo de antes a la mitad: el renglón, «Bajar a Excel» si sale y lo de abajo. */
    async tarde(dice: string | RegExp) {
      await expect(boton).toHaveText(dice);
      await expect(boton.locator('.animate-spin')).toHaveCount(1);
      await expect(page.locator('main .se-atenua')).toHaveCount(2 + (await bajar.count()));
      await expect(contenido).toHaveCSS('opacity', '0.5');
    },
  };
}

/** Desde aquí el tiempo de la página solo pasa con `page.clock.runFor`. Va antes de escoger: salta 10 s, de sobra para que una máquina lenta no llegue tarde. */
export async function pararReloj(page: Page) {
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 10_000));
}

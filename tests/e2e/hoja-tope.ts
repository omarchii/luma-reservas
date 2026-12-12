import { expect, type Locator } from '@playwright/test';

/**
 * Una hoja de celular que llega a su tope de 85 % (D-64) rueda solo por dentro (`ASheet`, tanda 4 de la 4c): al bajarla
 * hasta el final, la manija, la cabeza (etiqueta, título, texto y ✕) se quedan donde estaban, la ✕ no se monta en la
 * orilla, la hoja sigue pegada abajo (no asoma la página de atrás) y la cabeza lleva su línea fina de 1 px abajo.
 * Regresa la hoja arriba al terminar. `cuanto`: a cuántos px del último texto de la cabeza (su título o su renglón de
 * apoyo) se esconde lo que rueda: 16, el espacio entre piezas, más el aire propio de esa cabeza.
 */
export async function ruedaSoloElCuerpo(hoja: Locator, { cuanto = 16 }: { cuanto?: number } = {}) {
  const page = hoja.page();
  const alto = page.viewportSize()!.height;
  // Ya en su lugar: que termine de subir (su transición de 500 ms).
  await hoja.evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished.catch(() => undefined))));
  const h = (await hoja.boundingBox())!;
  expect(h.height, 'la hoja llega a su tope').toBeGreaterThan(alto * 0.85 - 1);
  expect(h.height).toBeLessThanOrEqual(alto * 0.85 + 0.5);
  // En px enteros (717 de 844, 629 de 740): con la orilla de arriba a media raya, abajo asomaba una raya de la página.
  expect(h.height, 'el tope, en px enteros').toBeCloseTo(Math.floor(alto * 0.85), 2);
  expect(await hoja.evaluate((x) => x.scrollHeight > x.clientHeight + 1), 'no cabe: rueda').toBe(true);
  const cabeza = hoja.locator('[data-cabeza]');
  const asa = hoja.locator('div.touch-none > span');
  const cerrar = hoja.getByRole('button', { name: /^Cerrar/ });
  const fijas = [asa, hoja.getByRole('heading').first(), ...((await cerrar.count()) ? [cerrar.first()] : [])];
  const lugares = () => Promise.all(fijas.map(async (l) => Math.round((await l.boundingBox())!.y * 2) / 2));
  const linea = () => cabeza.evaluate((c) => getComputedStyle(c).boxShadow);
  const antes = await lugares();
  expect(await linea(), 'sin rodar, sin línea').toBe('none');
  // La manija, a 12 de la orilla de arriba de la hoja (su aire), como en el dibujo.
  expect(Math.round((await asa.boundingBox())!.y - h.y)).toBe(12);

  await hoja.evaluate((x) => x.scrollTo(0, x.scrollHeight));
  await expect.poll(() => hoja.evaluate((x) => x.scrollTop)).toBeGreaterThan(0);
  expect(await lugares(), 'lo de arriba no se mueve').toEqual(antes);
  for (const l of fijas) await expect(l).toBeInViewport({ ratio: 1 });
  if (await cerrar.count()) {
    // La ✕ entera dentro de la hoja: no se monta en la orilla de arriba.
    const x = (await cerrar.first().boundingBox())!;
    expect(x.y).toBeGreaterThanOrEqual(h.y);
  }
  // La hoja sigue pegada abajo, sin franja de la página de atrás.
  const d = (await hoja.boundingBox())!;
  expect(d.y + d.height).toBeCloseTo(alto, 0);
  expect(await linea()).toMatch(/rgba\(44, 44, 44, 0\.1\) 0px 1px 0px 0px/);
  // Lo que rueda se esconde bajo la cabeza, que llega a las dos orillas de la hoja.
  const c = (await cabeza.boundingBox())!;
  expect([Math.round(c.x - d.x), Math.round(d.x + d.width - c.x - c.width)]).toEqual([0, 0]);
  const ultimo = await cabeza.evaluate((el) => {
    const hijos = [...el.querySelectorAll('h2, p')].filter((x) => x.getBoundingClientRect().height > 0);
    return Math.max(...hijos.map((x) => x.getBoundingClientRect().bottom));
  });
  expect(Math.round(c.y + c.height - ultimo)).toBe(cuanto);

  await hoja.evaluate((x) => x.scrollTo(0, 0));
  await expect.poll(linea).toBe('none');
}

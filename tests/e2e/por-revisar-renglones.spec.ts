import { expect, test, type Page } from '@playwright/test';
import { DUENA, visit } from './helpers';

// «Por revisar» en dos columnas o más: las tarjetas de un renglón comparten sus alturas (dibujo aprobado el 2026-12-24,
// 1798122201-2157). Y los márgenes de la página (`AnchoPagina`): 40 por lado y, pasado el tope de 1280, al centro. Se mide
// en el muestrario (sin datos sembrados), dentro del mismo armazón que la página de verdad.
test.use({ storageState: DUENA });
test.beforeEach(({}, info) => {
  test.skip(info.project.name === 'telefono', 'Los anchos los pone la prueba');
});
test.setTimeout(120_000);

/** Con títulos de una y dos líneas; `sinfrase` trae la tarjeta de Mariana sin frase de dinero, y `sintitulo`, una sin título. */
const ESCENAS = {
  escena: 'vista=porrevisar',
  sinfrase: 'vista=devuelto&lista=varias',
  frases: 'vista=frases',
  sintitulo: 'vista=porrevisar&mas=sintitulo',
  revisado: 'vista=revisado',
  revisadoSinTitulo: 'vista=revisado&mas=sintitulo',
} as const;

const abrir = async (page: Page, q: string) => {
  await visit(page, `/panel/muestrario/por-revisar?${q}`);
  await expect(page.locator('article').first()).toBeVisible();
};

/** Las partes de cada tarjeta, ya quietas (la entrada las sube 8 px). */
async function medir(page: Page) {
  await expect.poll(() => page.locator('article').evaluateAll((ts) => ts.every((t) => getComputedStyle(t).opacity === '1' && getComputedStyle(t).transform === 'none'))).toBe(true);
  return page.evaluate(() => {
    const caja = (e: Element | null | undefined) => {
      const r = e?.getBoundingClientRect();
      return r && r.height + r.width > 0 ? { x: r.left, y: r.top, abajo: r.bottom, der: r.right } : null;
    };
    const tarjetas = [...document.querySelectorAll('article')].map((t) => {
      const h3 = t.querySelector('h3');
      const linea = t.querySelector(':scope > .border-t');
      const pie = linea?.nextElementSibling ?? null;
      const rt = t.getBoundingClientRect();
      const dentro = [...t.querySelectorAll('*')].every((e) => {
        const r = e.getBoundingClientRect();
        return r.width === 0 || (r.left >= rt.left - 0.5 && r.right <= rt.right + 0.5 && r.top >= rt.top - 0.5 && r.bottom <= rt.bottom + 0.5);
      });
      return {
        caja: caja(t)!,
        titulo: caja(h3),
        renglones: h3 ? Math.round(h3.getBoundingClientRect().height / parseFloat(getComputedStyle(h3).lineHeight)) : 0,
        persona: caja(h3 ? h3.nextElementSibling : t.firstElementChild),
        linea: caja(linea),
        // La frase (el texto tras su ícono) o la nota; la línea sola no trae.
        frase: caja(linea?.querySelector(':scope > span, :scope > p')),
        boton: caja(pie?.querySelector('button')),
        ligas: caja(pie?.querySelector('a')),
        pie: caja(pie),
        dentro,
      };
    });
    return { tarjetas, seSale: document.documentElement.scrollWidth > window.innerWidth };
  });
}
type Tarjeta = Awaited<ReturnType<typeof medir>>['tarjetas'][number];

function porRenglon(ts: Tarjeta[]) {
  const rs = new Map<number, Tarjeta[]>();
  for (const t of ts) {
    const y = [...rs.keys()].find((k) => Math.abs(k - t.caja.y) <= 1) ?? t.caja.y;
    rs.set(y, [...(rs.get(y) ?? []), t]);
  }
  return [...rs.values()];
}

/** Cuánto se separan, de una tarjeta a otra del renglón, los que sí la traen. */
const desfase = (ts: Tarjeta[], de: (t: Tarjeta) => number | undefined) => {
  const ys = ts.map(de).filter((y) => y !== undefined);
  return ys.length ? Math.max(...ys) - Math.min(...ys) : 0;
};

for (const [ancho, columnas] of [[1024, 1], [1280, 2], [1440, 2], [1920, 3]] as const) {
  test(`a ${ancho}, en cada renglón todo empieza a la misma altura`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 900 });
    let conDosYUna = 0;
    let sinFrase = 0;
    let sinTitulo = 0;
    for (const [nombre, q] of Object.entries(ESCENAS)) {
      await abrir(page, q);
      const { tarjetas, seSale } = await medir(page);
      expect(seSale, nombre).toBe(false);
      expect(tarjetas.every((t) => t.dentro), `${nombre}: nada se sale de su tarjeta`).toBe(true);
      const renglones = porRenglon(tarjetas);
      expect(renglones[0].length, nombre).toBe(Math.min(columnas, tarjetas.length));
      if (columnas === 1) continue;
      for (const [i, r] of renglones.entries()) {
        const donde = `${nombre}, renglón ${i + 1}`;
        expect(desfase(r, (t) => t.titulo?.y), `${donde}: título`).toBeLessThanOrEqual(0.5);
        expect(desfase(r, (t) => t.persona?.y), `${donde}: persona`).toBeLessThanOrEqual(0.5);
        expect(r.every((t) => t.linea !== null), `${donde}: todas llevan su línea`).toBe(true);
        expect(desfase(r, (t) => t.linea?.y), `${donde}: línea`).toBeLessThanOrEqual(0.5);
        expect(desfase(r, (t) => t.frase?.y), `${donde}: frase`).toBeLessThanOrEqual(0.5);
        expect(desfase(r, (t) => t.boton?.y), `${donde}: botones`).toBeLessThanOrEqual(0.5);
        expect(desfase(r, (t) => t.pie?.abajo), `${donde}: abajo de ligas y botones`).toBeLessThanOrEqual(0.5);
        expect(desfase(r, (t) => t.caja.abajo), `${donde}: orilla de abajo`).toBeLessThanOrEqual(0.5);
        // El título aparta solo lo del más alto: queda a 14 de la persona.
        const conTitulo = r.filter((t) => t.titulo);
        if (conTitulo.length) expect(Math.min(...conTitulo.map((t) => t.persona!.y - t.titulo!.abajo)), `${donde}: sin aire de más`).toBeCloseTo(14, 0);
        if (new Set(conTitulo.map((t) => t.renglones)).size > 1) conDosYUna++;
        if (r.some((t) => !t.frase) && r.some((t) => t.frase)) sinFrase++;
        if (r.some((t) => !t.titulo) && conTitulo.length) sinTitulo++;
      }
    }
    // La prueba sirve si de verdad vio los tres casos juntos.
    if (columnas > 1) expect([conDosYUna, sinFrase, sinTitulo].every((n) => n > 0), `${conDosYUna} · ${sinFrase} · ${sinTitulo}`).toBe(true);
  });
}

test('en una columna cada tarjeta mide lo suyo, como antes', async ({ page }) => {
  for (const ancho of [390, 768, 1024]) {
    await page.setViewportSize({ width: ancho, height: 900 });
    for (const [nombre, q] of Object.entries(ESCENAS)) {
      await abrir(page, q);
      const { tarjetas, seSale } = await medir(page);
      expect(seSale, `${nombre} a ${ancho}`).toBe(false);
      for (const [i, t] of tarjetas.entries()) {
        const donde = `${nombre} a ${ancho}, tarjeta ${i + 1}`;
        expect(t.dentro, donde).toBe(true);
        const relleno = ancho < 1024 ? 20 : 24;
        // De arriba a abajo, lo que trae: 14 entre partes y el relleno en las orillas; sin frase, sin línea.
        expect(t.linea === null, donde).toBe(t.frase === null);
        const partes = [t.titulo, t.persona, t.linea, t.pie].filter((p) => p !== null);
        expect(partes[0].y - t.caja.y, donde).toBeCloseTo(relleno, 0);
        for (let k = 1; k < partes.length; k++) expect(partes[k].y - partes[k - 1].abajo, donde).toBeCloseTo(14, 0);
        if (t.pie) expect(t.caja.abajo - t.pie.abajo, donde).toBeCloseTo(relleno, 0);
      }
    }
  }
});

test('al quitar una tarjeta («Ya lo revisé»), las que quedan siguen alineadas', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await abrir(page, ESCENAS.sinfrase);
  const antes = await page.locator('article').count();
  await page.locator('article').first().getByRole('button', { name: 'Ya lo revisé' }).click();
  const hoja = page.getByRole('dialog');
  await hoja.getByRole('textbox').fill('Ya quedó.');
  await hoja.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.locator('article')).toHaveCount(antes - 1);
  await expect(hoja).toBeHidden();
  for (const r of porRenglon((await medir(page)).tarjetas)) {
    for (const parte of ['persona', 'linea', 'frase', 'boton'] as const) expect(desfase(r, (t) => t[parte]?.y), parte).toBeLessThanOrEqual(0.5);
  }
});

test('los márgenes de la página: 40 por lado y, pasado el tope de 1280, al centro', async ({ page }) => {
  const medidos: Record<string, unknown>[] = [];
  for (const ancho of [390, 768, 1024, 1280, 1440, 1600, 1920]) {
    await page.setViewportSize({ width: ancho, height: 900 });
    for (const [pagina, dir] of [['muestrario', '/panel/muestrario/por-revisar'], ['de verdad', '/panel/por-revisar']] as const) {
      await visit(page, dir);
      await expect(page.getByRole('heading', { level: 1, name: 'Por revisar' })).toBeVisible();
      const m = await page.evaluate(() => {
        const main = document.querySelector('main')!.getBoundingClientRect();
        // El tope de la página y, adentro, la columna de 560 de tableta.
        const tope = document.querySelector('main h1')!.closest('.max-w-\\[1280px\\]')!;
        const [t, c] = [tope, tope.firstElementChild!].map((e) => e.getBoundingClientRect());
        return { menu: main.left, izquierda: t.left - main.left, derecha: document.documentElement.clientWidth - t.right, empieza: c.left, termina: c.right };
      });
      medidos.push({ ancho, pagina, ...m });
      const esperado = ancho < 1024 ? 24 : Math.max(40, (ancho - m.menu - 1280) / 2);
      expect(m.izquierda, `${pagina} a ${ancho}, izquierda`).toBeCloseTo(esperado, 0);
      expect(m.derecha, `${pagina} a ${ancho}, derecha`).toBeCloseTo(esperado, 0);
    }
  }
  test.info().annotations.push({ type: 'márgenes', description: JSON.stringify(medidos) });
  if (process.env.VER_MARGENES) console.table(medidos);
});

import { expect, test } from '@playwright/test';
import { ALUMNA, ANCHOS, NUEVA_CEL, NUEVA_COMPU, conTiraLarga, elegirDia, esComputadora, hoyEnCancun, letraGrande, primerDiaDeLaTira, revisarAccesibilidad, visit } from './alumna-helpers';

test.describe('El horario con cuenta', () => {
  test.use({ storageState: ALUMNA });

  test('la tira de días se desliza en celular y, en computadora, caben todos o lleva flechas', async ({ page }) => {
    await visit(page, '/?vista=dia');
    const tira = page.getByRole('group', { name: 'Días' });
    const dias = tira.getByRole('button');
    const ancho = await tira.evaluate((el) => el.getBoundingClientRect().width);
    const boton = await dias.first().evaluate((el) => el.getBoundingClientRect().width);
    if (esComputadora(page)) {
      const n = await dias.count();
      // Con más de 7 días la tira se desliza con flechas (D1); con 7 o menos caben todos y no hay flechas.
      if (n > 7) await expect(page.getByRole('button', { name: 'Días que siguen', exact: true })).toBeVisible();
      else {
        expect(boton * n).toBeLessThanOrEqual(ancho + 1);
        await expect(page.getByRole('button', { name: 'Días que siguen', exact: true })).toHaveCount(0);
      }
    }
    else {
      // Seis a la vista: cada botón mide (ancho − 5 huecos de 8) / 6, al menos 44 px.
      expect(boton).toBeGreaterThanOrEqual(44);
      // Solo se desliza con más de seis días (en domingo hay seis: no se desliza).
      if ((await dias.count()) > 6) expect(await tira.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    }
  });

  test('por día: la tira, las clases y, en computadora, la columna derecha y el saldo', async ({ page }) => {
    const antes = hoyEnCancun();
    await visit(page, '/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Días' })).toBeVisible();
    // El primer botón es «HOY» si hoy tiene clase; si no (de noche o en domingo), el siguiente día con clase. Su nombre
    // contiene lo que se ve («HOY 1» → «Hoy 1, martes 1»): WCAG 2.5.3.
    const primero = primerDiaDeLaTira([antes, hoyEnCancun()]);
    const boton = page.getByRole('group', { name: 'Días' }).getByRole('button').first();
    await expect(boton).toHaveAccessibleName(primero.nombre);
    await expect(boton).toContainText(primero.texto);
    await elegirDia(page, 1);
    await expect(page.getByRole('link', { name: /Reservar$/ }).filter({ visible: true }).first()).toBeVisible();
    if (esComputadora(page)) {
      await expect(page.getByRole('heading', { level: 1, name: 'Horario' })).toBeVisible();
      await expect(page.getByRole('heading', { name: /^Buen(os días|as tardes|as noches), Sofía\.$/ })).toBeVisible();
      await expect(page.getByText('Tu próxima clase')).toBeVisible();
      await expect(page.getByRole('complementary', { name: 'Menú' }).getByText(/clases? te queda/)).toBeVisible();
    } else {
      await expect(page.getByRole('button', { name: 'Elegir coach' })).toBeVisible();
    }
    await revisarAccesibilidad(page);
  });

  // D-63: con el menú angosto (menos de 1200) la columna del saludo baja de 372 a 280 para que mande el horario.
  test('la columna del saludo: 280 con el menú angosto y 372 con el menú abierto', async ({ page }) => {
    test.skip(!esComputadora(page), 'La columna es de computadora');
    await visit(page, '/');
    const columna = page.getByRole('complementary', { name: 'Tu día' });
    const saludo = columna.getByRole('heading', { level: 2 }).first();
    for (const [w, mide, letra] of [[1024, 280, '22px'], [1199, 280, '22px'], [1200, 372, '28px'], [1440, 372, '28px']] as const) {
      await page.setViewportSize({ width: w, height: 900 });
      await expect.poll(async () => Math.round((await columna.boundingBox())!.width), { message: `a ${w}` }).toBe(mide);
      await expect(saludo).toHaveCSS('font-size', letra);
      // Nada se sale de la columna ni se corta.
      expect(await columna.evaluate((c) => c.scrollWidth - c.clientWidth), `a ${w}`).toBe(0);
    }
    // H2 (`e-sal-1024`): el saludo cambia con la hora; si no cabe en un renglón, se parte después de la coma, y ni el
    // saludo ni el nombre se parten a la mitad (un nombre muy largo baja solo a su renglón).
    const renglones = (g: string, n: string) =>
      saludo.evaluate(
        (h, [g, n]) => {
          const [a, b] = [h.children[0] as HTMLElement, h.children[1] as HTMLElement];
          a.textContent = g;
          b.textContent = n;
          const alto = parseFloat(getComputedStyle(h).lineHeight);
          return { saludo: Math.round(a.offsetHeight / alto), nombreAbajo: b.offsetTop > a.offsetTop, todo: Math.round(h.getBoundingClientRect().height / alto) };
        },
        [g, n],
      );
    /**
     * Si `texto`, sin partir, cabe en el ancho del saludo. Lo que mide depende de cómo dibuja las letras cada sistema: el
     * Chromium de Linux (CI y la Red) pone cada letra en píxel entero y le salen más anchas que en Windows. La prueba pide
     * lo que diga la regla con el texto medido ahí mismo (como «Te espera» en espera.alumna.ts).
     */
    const cabe = (texto: string) =>
      saludo.evaluate((h, texto) => {
        const copia = h.children[1].cloneNode() as HTMLElement;
        copia.textContent = texto;
        copia.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;max-width:none';
        h.append(copia);
        const ancho = copia.getBoundingClientRect().width;
        copia.remove();
        const s = getComputedStyle(h);
        return ancho <= h.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
      }, texto);
    /** Lo que pide la regla: en un renglón si cabe; si no, partido después de la coma, con el nombre entero si cabe solo. */
    const regla = async (g: string, n: string) =>
      (await cabe(`${g} ${n}`)) ? { saludo: 1, nombreAbajo: false, todo: 1 } : { saludo: 1, nombreAbajo: true, todo: (await cabe(n)) ? 2 : 3 };
    await page.setViewportSize({ width: 1024, height: 900 });
    // Estos caben o no caben con holgura en cualquier sistema: se piden fijos.
    expect(await renglones('Buenas noches,', 'Sofía.'), 'a 1024, partido después de la coma').toEqual({ saludo: 1, nombreAbajo: true, todo: 2 });
    expect(await cabe('María Fernanda.'), 'un nombre largo que cabe solo en el renglón de 232').toBe(true);
    expect(await renglones('Buenas tardes,', 'María Fernanda.'), 'un nombre largo, solo en su renglón').toEqual({ saludo: 1, nombreAbajo: true, todo: 2 });
    expect(await renglones('Buenos días,', 'Ana.'), 'si cabe, en un renglón').toEqual({ saludo: 1, nombreAbajo: false, todo: 1 });
    // El muy largo del dibujo (`muy`) llena casi todo el renglón: en Windows mide 228 de 232 y va en uno; en Linux, 241,
    // y se parte entre palabras, como lo haría el CSS del dibujo (`.ge-sal-t>em`: `max-width:100%`, `white-space:normal`).
    expect(await renglones('Buenas noches,', 'María de los Ángeles.'), 'un nombre muy largo, solo en su renglón').toEqual(await regla('Buenas noches,', 'María de los Ángeles.'));
    // A 1280 (372) «Buenas noches, Sofía.» mide 305 de 308 en Windows y va en un renglón, como el dibujo; en Linux, 310.
    await page.setViewportSize({ width: 1280, height: 900 });
    expect(await renglones('Buenas noches,', 'Sofía.'), 'a 1280 (372), en un renglón si cabe').toEqual(await regla('Buenas noches,', 'Sofía.'));
  });

  // C8 (revisión de la tanda 10, menor 1): con «10:00» y «Reservas cerradas», a 360 el estado se salía 8.9 px en el relleno
  // de la tarjeta. Como «Tu lugar te espera», sin lugar baja a dos renglones y queda dentro de sus 16 px.
  test('por día a 360: «Reservas cerradas» con «10:00» queda dentro de la tarjeta; a 390 en un renglón', async ({ page }) => {
    test.skip(esComputadora(page), 'La tarjeta de celular');
    await visit(page, '/');
    await elegirDia(page, 1);
    const tarjeta = page.getByRole('main').locator('a[href^="/clase/"]').filter({ visible: true, hasText: / lugar/ }).first();
    /** Lo que sobra entre lo escrito del estado y el relleno derecho de la tarjeta, y sus renglones. */
    const medir = () =>
      tarjeta.evaluate((a) => {
        a.querySelector('span.tabular-nums')!.firstChild!.textContent = '10';
        const texto = [...a.querySelectorAll('span')].filter((s) => s.checkVisibility()).find((s) => /lugar(es)?$|^Reservas cerradas$/.test(s.textContent ?? '') && !s.querySelector('span'))!;
        texto.lastChild!.textContent = 'Reservas cerradas';
        const r = document.createRange();
        r.selectNodeContents(texto);
        const rs = [...r.getClientRects()];
        const borde = a.getBoundingClientRect().right - parseFloat(getComputedStyle(a).paddingRight) - parseFloat(getComputedStyle(a).borderRightWidth);
        return { sobra: borde - Math.max(...rs.map((q) => q.right)), renglones: new Set(rs.map((q) => Math.round(q.top))).size };
      });
    const a390 = await medir();
    expect(a390.sobra).toBeGreaterThanOrEqual(-0.5);
    expect(a390.renglones).toBe(1);
    await page.setViewportSize({ width: 360, height: 800 });
    expect((await medir()).sobra).toBeGreaterThanOrEqual(-0.5);
  });

  test('el filtro de coach deja ver solo sus clases', async ({ page }) => {
    await visit(page, '/');
    if (esComputadora(page)) {
      await page.getByRole('group', { name: 'Elegir coach' }).getByRole('button').first().click();
    } else {
      await page.getByRole('button', { name: 'Elegir coach' }).click();
      await page.getByRole('menu', { name: 'Ver las clases de' }).getByRole('menuitemradio').nth(1).click();
      await expect(page).toHaveURL(/coach=/);
      await page.getByRole('button', { name: 'Ver todas' }).filter({ visible: true }).first().click();
      await expect(page).not.toHaveURL(/coach=/);
      return;
    }
    const viendo = page.getByRole('status').filter({ hasText: 'Solo las clases de' });
    await expect(viendo).toBeVisible();
    await expect(page).toHaveURL(/coach=/);
    await viendo.getByRole('button', { name: 'Ver todas' }).click();
    await expect(viendo).toHaveCount(0);
  });

  test('el menú de coach sale de la pastilla y el día enseña solo sus clases', async ({ page }) => {
    test.skip(esComputadora(page), 'En computadora son las caritas');
    await visit(page, '/?vista=dia');
    const pastilla = page.getByRole('button', { name: 'Elegir coach' });
    await pastilla.click();
    await expect(pastilla).toHaveAttribute('aria-expanded', 'true');
    const menu = page.getByRole('menu', { name: 'Ver las clases de' });
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // Escape cierra y el foco vuelve a la pastilla.
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(pastilla).toBeFocused();
    await pastilla.click();
    // Tab que sale del menú lo cierra.
    await page.keyboard.press('Shift+Tab');
    await expect(menu).toHaveCount(0);
    await pastilla.click();
    const una = menu.getByRole('menuitemradio').nth(1);
    const nombre = (await una.locator('b').textContent())!;
    await una.click();
    await expect(menu).toHaveCount(0);
    await expect(page.getByRole('button', { name: `Coach: ${nombre}. Cambiar` })).toBeVisible();
    await expect(page).toHaveURL(/coach=/);
    // Solo sus clases (las tarjetas visibles dicen «con <su nombre>»), o el aviso al centro si ese día no da clase.
    // Se cuentan tarjetas, no enlaces: una clase atenuada tampoco era enlace antes.
    const tarjetas = page.getByRole('main').getByText(/^con /).filter({ visible: true });
    const ajenas = tarjetas.filter({ hasNotText: nombre });
    // Su propia clase («Tu lugar») sale aunque sea de otra coach (lectura 30): solo esas pueden ser ajenas.
    const suyas = page.getByRole('main').getByText(/^Tu lugar/).filter({ visible: true });
    expect(await ajenas.count()).toBeLessThanOrEqual(await suyas.count());
    // Sin tarjetas: o no da clase ese día, o ya pasaron todas las suyas y su turno es un renglón (tarea 23; pasa en la noche,
    // cuando la última clase de hoy ya empezó y la coach del menú es la de hoy).
    if ((await tarjetas.count()) === 0) {
      const noDa = page.getByText(`${nombre} no da clase este día.`);
      const yaPasaron = page.getByRole('main').getByText(/^Las clases de la (mañana|tarde) ya pasaron\.$/).filter({ visible: true });
      await expect(noDa.or(yaPasaron).first()).toBeVisible();
    }
    await page.getByRole('button', { name: 'Ver todas' }).filter({ visible: true }).first().click();
    await expect(page).not.toHaveURL(/coach=/);
    await expect(page.getByRole('button', { name: 'Elegir coach' })).toBeVisible();
    await revisarAccesibilidad(page);
  });

  test('Tu cuenta trae el pase con tu saldo', async ({ page }) => {
    await visit(page, '/cuenta');
    await expect(page.getByRole('link', { name: /^Tu paquete: / })).toBeVisible();
  });

  // 4c, quinta página, grupo 2 (`h-150-*`, con la corrección del usuario del 2026-12-11): con la letra al 150 %, si no cabe
  // todo en un renglón, arriba van la etiqueta de la semana, la vista y la campana; abajo, «Horario» a la izquierda y las
  // caritas a la derecha, en el mismo renglón y sin pisar nada. Las caritas no cambian de tamaño ni de encimado. A 1440
  // cabe en uno. La regla mide lo que cabe, no el ancho de la ventana. Con la tira larga (D1; bloque 14, B2) la regla va por
  // ancho: dos renglones bajo 34,4 rem de renglón, así que a 1440 también; arriba el mes en lugar de la semana.
  test('con la letra al 150 %, el renglón del título va en dos si no cabe: arriba la semana, la vista y la campana; abajo «Horario» y las caritas', async ({ page }) => {
    test.skip(!esComputadora(page), 'Las caritas son de computadora');
    await visit(page, '/');
    const renglon = page.locator('[data-titulo-horario]').filter({ visible: true });
    const caritas = renglon.getByRole('group', { name: 'Elegir coach' });
    // Si va la tira larga lo dicen los datos (horario.json), no la pantalla, y la pantalla debe coincidir: así la rama no
    // cambia con la hora a la que se corre (regla 5).
    const conTira = conTiraLarga();
    await (conTira ? expect(renglon).toHaveAttribute('data-tira', '') : expect(renglon).not.toHaveAttribute('data-tira'));
    const medir = () =>
      renglon.evaluate((r) => {
        const caja = (e: Element) => e.getBoundingClientRect();
        // El bloque del título: el de la etiqueta de la semana (la que se apaga con el aviso) y «Horario».
        const titulo = r.querySelector('[data-apaga-con-aviso~="flota"]')!.parentElement!;
        const [et, h] = [titulo.children[0], titulo.children[1]].map((e) => {
          const q = document.createRange();
          q.selectNodeContents(e);
          return q.getBoundingClientRect();
        });
        const c = caja(r.querySelector('[data-caritas]')!);
        const vista = caja(r.querySelector('[role=group][aria-label="Cómo ver las clases"]')!);
        const campana = caja([...r.querySelectorAll('button')].find((b) => /^Tus avisos/.test(b.getAttribute('aria-label') ?? ''))!);
        const centro = (q: DOMRect) => q.top + q.height / 2;
        const fotos = [...r.querySelectorAll('[data-caritas] button')].map(caja);
        return {
          et,
          h,
          c,
          vista,
          campana,
          // Dos renglones: las caritas debajo de la vista, en el renglón de «Horario».
          dos: c.top >= vista.bottom - 0.5,
          mismoRenglon: Math.abs(centro(c) - centro(h)) <= 2,
          // El centro del texto (sus letras pasan de su renglón) dentro de lo alto de la vista.
          etConVista: centro(et) > vista.top && centro(et) < vista.bottom,
          alaDerecha: Math.round(c.right - campana.right),
          libre: c.left - h.right,
          fotos: fotos.map((f) => Math.round(f.width)),
          encimado: fotos.slice(1).map((f, i) => Math.round(fotos[i].right - f.left)),
        };
      });
    const normal = await medir();
    await letraGrande(page);
    for (const w of [1024, 1280, 1440]) {
      await page.setViewportSize({ width: w, height: 900 });
      await expect.poll(async () => (await medir()).campana.width, { message: `${w}: la campana crece con la letra` }).toBeGreaterThan(normal.campana.width);
      const m = await medir();
      // Del mismo tamaño y con el mismo encimado que con la letra normal crecida al 150 % (todo va en rem).
      expect(m.fotos, `${w}: las caritas, cada una`).toEqual(normal.fotos.map((f) => Math.round(f * 1.5)));
      expect(m.encimado, `${w}: el encimado`).toEqual(normal.encimado.map((e) => Math.round(e * 1.5)));
      if (w === 1440 && !conTira) {
        expect(m.dos, `${w}: cabe en un renglón`).toBe(false);
        expect(m.c.left - m.h.right, `${w}: sin pisar el título`).toBeGreaterThanOrEqual(8);
        continue;
      }
      expect(m.dos, `${w}: en dos renglones`).toBe(true);
      expect(m.etConVista, `${w}: la semana arriba, en el renglón de la vista (${JSON.stringify([m.et, m.vista])})`).toBe(true);
      expect(m.mismoRenglon, `${w}: «Horario» y las caritas en el mismo renglón`).toBe(true);
      expect(m.alaDerecha, `${w}: las caritas terminan donde la campana`).toBe(0);
      expect(m.libre, `${w}: las caritas no pisan «Horario»`).toBeGreaterThanOrEqual(8);
    }
    await expect(caritas).toBeVisible();
  });

  // 4c, sexta página, grupo 8 (`i-fil-*`, aprobado el 2026-12-12): con la letra al 150 %, a 1024 y 1280 el renglón de cada
  // clase no cabe con la foto: se quita, también la de «Tu próxima clase» de la columna derecha, y caben la hora, la coach con
  // su estado y el botón, sin cortes ni encimados. A 1440 cabe y la foto se queda; con la letra normal, siempre.
  test('con la letra al 150 %, las filas sin la foto donde no caben, y «Tu próxima clase» tampoco', async ({ page }) => {
    test.skip(!esComputadora(page), 'Las filas son de computadora');
    await visit(page, '/?vista=dia');
    await elegirDia(page, 1);
    const fotos = page.locator('[data-foto-fila]');
    const proxima = page.locator('section[aria-labelledby="rail-proxima"]');
    const fotoProxima = proxima.locator('> div > span[aria-hidden]');
    await expect(fotoProxima).toHaveCount(1);
    const medir = () =>
      page.evaluate(() => {
        const filas = [...document.querySelectorAll('[data-foto-fila]')].map((f) => f.parentElement!).filter((f) => f.getBoundingClientRect().width > 0);
        return filas.map((f) => {
          const caja = (e: Element) => e.getBoundingClientRect();
          // Las piezas del renglón: el bloque de la hora se deshace en computadora (`display: contents`).
          const piezas = [...f.children].flatMap((e) => (getComputedStyle(e).display === 'contents' ? [...e.children] : [e])).filter((e) => caja(e).width > 0);
          // Cortes: un texto que no cabe en su caja (la coach se corta con «…»).
          const cortados = [...f.querySelectorAll('b, span')].filter((e) => e.scrollWidth > e.clientWidth + 0.5 && getComputedStyle(e).overflow === 'hidden').length;
          // Encimados: dos piezas seguidas del renglón que se pisan.
          const encimados = piezas.slice(1).filter((e, i) => caja(e).left < caja(piezas[i]).right - 0.5).length;
          const dentro = piezas.every((e) => caja(e).right <= caja(f).right + 0.5);
          return { cortados, encimados, dentro };
        });
      });
    for (const w of [1024, 1280, 1440]) {
      await page.setViewportSize({ width: w, height: 900 });
      await expect(fotos.filter({ visible: true }).first(), `${w}: con la letra normal, la foto en la fila`).toBeVisible();
      await expect(fotoProxima, `${w}: con la letra normal, la foto en «Tu próxima clase»`).toBeVisible();
    }
    await letraGrande(page);
    for (const w of [1024, 1280, 1440]) {
      await page.setViewportSize({ width: w, height: 900 });
      if (w === 1440) {
        await expect(fotos.filter({ visible: true }).first(), `${w}: cabe con la foto`).toBeVisible();
        await expect(fotoProxima, `${w}: «Tu próxima clase» con su foto`).toBeVisible();
      } else {
        await expect.poll(() => fotos.filter({ visible: true }).count(), { message: `${w}: las filas sin la foto` }).toBe(0);
        await expect(fotoProxima, `${w}: «Tu próxima clase» sin la foto`).toBeHidden();
      }
      const m = await medir();
      expect(m.length, `${w}: hay filas`).toBeGreaterThan(0);
      expect(m.map((f) => f.cortados), `${w}: sin cortes`).toEqual(m.map(() => 0));
      expect(m.map((f) => f.encimados), `${w}: sin encimados`).toEqual(m.map(() => 0));
      expect(m.every((f) => f.dentro), `${w}: dentro del renglón`).toBe(true);
    }
  });

  // En la vista Semana no hay filas que se queden sin foto, pero con la letra al 150 % la columna derecha a 1024 deja a «Tu
  // próxima clase» muy angosta: si la tarjeta mide menos de 10 rem, su foto se va y la hora, la clase y «Ver mi reserva»
  // caben dentro, sin encimarse (lo pidió el usuario el 2026-12-12, tras comparar la tanda 5 de la 4c). A 1280 y 1440 mide
  // más y la foto se queda; con la letra normal, siempre.
  test('en la vista Semana con la letra al 150 %, «Tu próxima clase» sin la foto si no cabe, y todo dentro', async ({ page }) => {
    test.skip(!esComputadora(page), 'La columna derecha es de computadora');
    await visit(page, '/?vista=semana');
    const proxima = page.locator('section[aria-labelledby="rail-proxima"]');
    const fotoProxima = proxima.locator('> div > span[aria-hidden]');
    await expect(fotoProxima).toHaveCount(1);
    // Cada texto de la tarjeta (medido por sus letras, no por su caja) dentro de su relleno, y la foto sin pisar el texto.
    // `ancho`: lo que mide la tarjeta entera, en rem (a 1024, 8.67; a 1280 y 1440, 11.5).
    // La coach sin foto lleva su inicial dentro del cuadro de la foto (CoachAvatar): esa letra es parte de la foto, no texto
    // que la foto pueda pisar. Antes se contaba y la prueba fallaba según el día: la clase de Sofía es la última de los 7 días
    // (e2e-prepare.ts), de Gaby (la única con foto) si hoy es sábado, domingo o lunes, y de otra coach, con su inicial, de
    // martes a viernes. Por eso, abajo, cada ancho se mide con la foto y con la inicial, sea el día que sea.
    const medir = () =>
      proxima.evaluate((s) => {
        const caja = s.getBoundingClientRect();
        const cs = getComputedStyle(s);
        const derecha = caja.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth);
        const fotoCoach = s.querySelector(':scope > div > span[aria-hidden]')!;
        const textos = document.createTreeWalker(s, NodeFilter.SHOW_TEXT);
        const fuera: string[] = [];
        let izquierdaTexto = Infinity;
        while (textos.nextNode()) {
          const n = textos.currentNode as Text;
          if (!n.data.trim() || fotoCoach.contains(n)) continue;
          const r = document.createRange();
          r.selectNodeContents(n);
          for (const c of r.getClientRects()) {
            if (c.width === 0) continue;
            if (c.right > derecha + 0.5) fuera.push(n.data.trim());
            if (n.parentElement!.closest('h2, h3') === null && n.parentElement!.closest('a') === null) izquierdaTexto = Math.min(izquierdaTexto, c.left);
          }
        }
        // «Ver mi reserva» entero (con su orilla) dentro del relleno de la tarjeta.
        if (s.querySelector('a')!.getBoundingClientRect().right > derecha + 0.5) fuera.push('el botón «Ver mi reserva»');
        const foto = fotoCoach.getBoundingClientRect();
        const pisa = foto.width > 0 && foto.right > izquierdaTexto + 0.5;
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
        return { fuera, pisa, ancho: caja.width / rem };
      });
    // Si la coach de su clase tiene foto, se mide también con su inicial, como sale la que no tiene (la foto se esconde y la
    // letra va en su lugar, como en CoachAvatar; luego se deja como estaba). Si ya trae la inicial, basta con medirla así.
    const conInicial = (si: boolean) =>
      fotoProxima.evaluate((a, si) => {
        const img = a.querySelector('img');
        if (!img) return false;
        img.style.display = si ? 'none' : '';
        if (si) a.append('V');
        else if (a.lastChild?.nodeType === Node.TEXT_NODE) a.lastChild.remove();
        return true;
      }, si);
    for (const w of [1024, 1280, 1440]) {
      await page.setViewportSize({ width: w, height: 900 });
      await expect(fotoProxima, `${w}: con la letra normal, la foto`).toBeVisible();
      const m = await medir();
      expect(m.fuera, `${w}: con la letra normal, todo dentro`).toEqual([]);
      expect(m.pisa, `${w}: con la letra normal, la foto no pisa el texto`).toBe(false);
      if (await conInicial(true)) {
        const i = await medir();
        await conInicial(false);
        expect(i.fuera, `${w}: con la letra normal y la inicial, todo dentro`).toEqual([]);
        expect(i.pisa, `${w}: con la letra normal, la inicial no cuenta como texto pisado`).toBe(false);
      }
    }
    await letraGrande(page);
    for (const w of [1024, 1280, 1440]) {
      await page.setViewportSize({ width: w, height: 900 });
      if (w === 1024) await expect(fotoProxima, `${w}: sin la foto`).toBeHidden();
      else await expect(fotoProxima, `${w}: con la foto`).toBeVisible();
      const m = await medir();
      expect(m.ancho < 10, `${w}: la tarjeta mide ${m.ancho.toFixed(2)} rem`).toBe(w === 1024);
      expect(m.fuera, `${w}: todo dentro`).toEqual([]);
      expect(m.pisa, `${w}: la foto no pisa el texto`).toBe(false);
    }
  });
});

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Día o Semana se recuerda (${ancho})`, () => {
    test.use({ storageState: ancho === 'cel' ? NUEVA_CEL : NUEVA_COMPU });

    test('Semana, y al volver sigue en Semana', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      await visit(page, '/');
      const guardado = page.waitForResponse((r) => r.request().method() === 'POST');
      await page.getByRole('button', { name: 'Ver la semana' }).click();
      await expect(page.getByRole('region', { name: 'Las clases de la semana' })).toBeVisible();
      await guardado;
      await visit(page, '/');
      await expect(page.getByRole('region', { name: 'Las clases de la semana' })).toBeVisible();
      await revisarAccesibilidad(page);
      const deVuelta = page.waitForResponse((r) => r.request().method() === 'POST');
      await page.getByRole('button', { name: 'Ver el día' }).click();
      await deVuelta;
    });
  });
}

test.describe('El horario sin cuenta', () => {
  test('el horario, los precios y Entrar; tocar una clase lleva a Entrar', async ({ page }) => {
    await visit(page, '/');
    await expect(page.getByRole('link', { name: 'Entrar', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: esComputadora(page) ? 'Precios' : 'Elige tu plan' })).toBeVisible();
    if (esComputadora(page)) {
      await expect(page.getByRole('region', { name: 'Las clases de la semana' })).toBeVisible();
      await expect(page.getByText('¿Primera vez en LÜMA?')).toBeVisible();
    } else {
      await expect(page.getByRole('button', { name: 'Elegir coach' })).toBeVisible();
      await elegirDia(page, 1);
    }
    await revisarAccesibilidad(page);
    await page.getByRole('link', { name: /Reservar$/ }).filter({ visible: true }).first().click();
    await expect(page).toHaveURL(/\/entrar\?volver=%2Fclase%2F/);
    await expect(page.getByRole('button', { name: /Entra con un código$/ })).toBeVisible();
  });

  // C8 (entrar-15): a 360 «LÜMA · Coach · Entrar» no cabía y «Entrar» se comía el margen. Cede lo secundario: dos de las tres caritas.
  test('a 360 la cabecera cabe con sus 20 px a cada lado; a 390 trae sus tres caritas', async ({ page }) => {
    test.skip(esComputadora(page), 'La cabecera de celular');
    const caritas = page.getByRole('button', { name: 'Elegir coach' }).locator('span[aria-hidden] > span'); // la foto de una coach (img) no es otra carita
    await visit(page, '/');
    await expect(caritas.filter({ visible: true })).toHaveCount(3);
    await page.setViewportSize({ width: 360, height: 800 });
    const entrar = await page.getByRole('link', { name: 'Entrar', exact: true }).boundingBox();
    expect(360 - (entrar!.x + entrar!.width)).toBeGreaterThanOrEqual(19.5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    await expect(caritas.filter({ visible: true })).toHaveCount(1);
  });
});

test.describe('Una dirección con datos que no son de nadie', () => {
  test.use({ storageState: ALUMNA });

  test('?coach=nada&vista=x&dia=y no atenúa nada y las clases siguen con su enlace', async ({ page }) => {
    await visit(page, '/?coach=nada&vista=x&dia=y');
    await expect(page.getByRole('link', { name: /Reservar$/ }).filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'Solo las clases de' })).toHaveCount(0);
  });
});

test.describe('La semana por páginas', () => {
  test.use({ storageState: ALUMNA });
  test('la semana va por páginas, con flechas', async ({ page }) => {
    await visit(page, '/?vista=semana');
    await expect(page.getByText('Estos 7 días', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Los 7 días anteriores' })).toBeDisabled();
    const siguiente = page.getByRole('button', { name: 'Los 7 días que siguen' });
    // Si la ventana cabe en una sola semana, no hay a dónde ir.
    test.skip(await siguiente.isDisabled(), 'La ventana cabe en una sola semana');
    await siguiente.click();
    await expect(page.getByText('Los 7 que siguen', { exact: true })).toBeVisible();
    await expect(page).toHaveURL(/semana=1/);
    // En la última página, «Los 7 días que siguen» queda apagada; con la ventana de dos semanas, el regreso funciona.
    if (await siguiente.isDisabled()) {
      await expect(page.getByRole('button', { name: 'Los 7 días anteriores' })).toBeFocused();
      await page.getByRole('button', { name: 'Los 7 días anteriores' }).click();
      await expect(page.getByText('Estos 7 días', { exact: true })).toBeVisible();
      await expect(siguiente).toBeFocused();
      await siguiente.click();
    }
    // 2b (crítica 1): cada día que todavía no abre dice «Abre…» una sola vez en su columna; abajo ya no hay nota (C4).
    const region = page.getByRole('region', { name: 'Las clases de la semana' });
    const sinAbrir = await region.locator('.opacity-40').count();
    await expect(region.getByText('Abre', { exact: true }).filter({ visible: true })).toHaveCount(sinAbrir);
    await expect(region.locator('p')).toHaveCount(0);
    await revisarAccesibilidad(page);
    // La página no se queda pegada: de «Los 7 que siguen» a Día y de regreso, la semana abre otra vez en la de hoy.
    await page.getByRole('button', { name: 'Ver el día' }).click();
    await page.getByRole('button', { name: 'Ver la semana' }).click();
    await expect(page.getByText('Estos 7 días', { exact: true })).toBeVisible();
    await expect(page).not.toHaveURL(/semana=/);
    // Se deja guardado «Día», como lo trae la siembra. Se espera a que se guarde (`saveScheduleViewAction` va sin esperar
    // respuesta en la pantalla): si no, la prueba que sigue con la misma cuenta abre todavía en «Ver la semana».
    await Promise.all([
      page.waitForResponse((r) => r.request().method() === 'POST' && r.request().headers()['next-action'] !== undefined),
      page.getByRole('button', { name: 'Ver el día' }).click(),
    ]);
  });
});

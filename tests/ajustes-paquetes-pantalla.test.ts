import { describe, expect, it } from 'vitest';
import type { PaqueteAjuste } from '@/lib/equipo/paquetes';
import * as P from '@/lib/panel/ajustes/paquetes';

const paq = (x: Partial<PaqueteAjuste> = {}): PaqueteAjuste => ({
  id: 'a', nombre: '12 clases', subtitulo: '', precioCents: 210000, clases: 12, vigenciaDias: 30, recomendado: false, muestra: false, aLaVenta: true, orden: 1, alumnas: 14, seVendio: false, marca: 'm', ...x,
});

describe('Paquetes: cómo se dicen', () => {
  it('el detalle de la tarjeta (pqDet, p3-linea.js:173)', () => {
    expect(P.detalleDe(paq())).toBe('30 días');
    expect(P.detalleDe(paq({ nombre: 'Clase muestra', clases: 1 }))).toBe('1 clase · 30 días');
    expect(P.detalleDe(paq({ nombre: 'Ilimitado', clases: null }))).toBe('Sin límite · 30 días');
    expect(P.detalleDe(paq({ nombre: 'Promo', clases: 6, vigenciaDias: 1 }))).toBe('6 clases · 1 día');
  });

  it('la seña: no se vende, el recomendado o la muestra, en ese orden', () => {
    expect(P.senaDe(paq({ aLaVenta: false, recomendado: true }))).toBe('fuera');
    expect(P.senaDe(paq({ recomendado: true }))).toBe('recomendado');
    expect(P.senaDe(paq({ muestra: true }))).toBe('muestra');
    expect(P.senaDe(paq())).toBeNull();
  });

  it('el costo por clase (p8)', () => {
    expect(P.costoPorClase(paq())).toBe('$175');
    expect(P.costoPorClase(paq({ precioCents: 265000, clases: 16 }))).toBe('$166');
    expect(P.costoPorClase(paq({ clases: null }))).toBe('—');
    // Como la app de la alumna: centavos redondeados y luego pesos ($299 en 200 clases: $2, no $1; revisión C4, B4).
    expect(P.costoPorClase(paq({ precioCents: 29900, clases: 200 }))).toBe('$2');
  });
});

describe('Paquetes: los topes (3c, F6; dibujo `xf-`, p15n-a-zvc-ficha.js)', () => {
  const viejo = paq({ nombre: 'Promoción de regreso a clases de enero' }); // 38
  const con = (nombre: string, p: PaqueteAjuste | null) => ({ ...P.formaDe(p), nombre, precio: '$1,700' });

  it('las letras se cuentan como se guardan: sin espacios de más y un emoji es una', () => {
    expect(P.letrasDe('Promoción de San Valentín 2027')).toBe(30);
    expect(P.letrasDe('  Promo   de mayo ')).toBe(13);
    expect(P.letrasDe('n\u0303\u{1F338}')).toBe(2);
  });

  it('el contador, desde la letra 21', () => {
    expect(P.contadorNombre('a'.repeat(20))).toBeNull();
    expect(P.contadorNombre('a'.repeat(21))).toBe('21 de 30');
    expect(P.contadorNombre(viejo.nombre)).toBe('38 de 30');
  });

  it('el campo no deja pasar de 30 letras, y la 30 puede ser un emoji', () => {
    const a = (n: number) => 'a'.repeat(n);
    const escribe = (nuevo: string, antes: string, p: PaqueteAjuste | null = null) => P.nombreEscrito(nuevo, antes, nuevo.length, p).valor;
    expect(escribe(a(30), a(29))).toBe(a(30));
    expect(escribe(`${a(30)}b`, a(30))).toBe(a(30));
    expect(escribe(`${a(29)}\u{1F338}`, a(29))).toBe(`${a(29)}\u{1F338}`);
    expect(escribe(`${a(30)}\u{1F338}`, a(30))).toBe(a(30));
    expect(escribe(`${a(29)}\u{1F338}b`, `${a(29)}\u{1F338}`)).toBe(`${a(29)}\u{1F338}`);
    // Lo pegado se corta hasta donde cabe, sin tocar lo que ya estaba ni partir un emoji.
    expect(escribe(`${a(20)}\u{1F338}\u{1F339}${a(20)}`, '')).toBe(`${a(20)}\u{1F338}\u{1F339}${a(8)}`);
    expect(P.nombreEscrito(`Promo${'x'.repeat(40)} de mayo`, 'Promo de mayo', 45, null)).toEqual({ valor: `Promo${'x'.repeat(17)} de mayo`, cursor: 22 });
    // Una letra igual a las de junto, en medio: el cursor se queda donde se escribió.
    expect(P.nombreEscrito(a(31), a(30), 2, null)).toEqual({ valor: a(30), cursor: 1 });
    // Un emoji cambiado por otro (comparten la mitad de su código) no se parte.
    expect(escribe(`${a(29)}\u{1F339}b`, `${a(29)}\u{1F338}`)).toBe(`${a(29)}\u{1F339}`);
    // Lo que cabe se queda tal cual, y borrar siempre se puede.
    expect(P.nombreEscrito('Promo', 'Promoción', 5, null)).toEqual({ valor: 'Promo', cursor: null });
  });

  it('el campo cuenta el acento suelto como el contador y el servidor: una letra', () => {
    const suelto = (s: string) => s.normalize('NFD');
    // 30 letras con los acentos sueltos (32 caracteres): cabe y no pierde nada.
    const san = 'Promoción de San Valentín 2027';
    expect(P.nombreEscrito(suelto(san), '', suelto(san).length, null)).toEqual({ valor: suelto(san), cursor: null });
    // Con una de más se quita solo esa, y el cursor queda en su lugar.
    expect(P.nombreEscrito(`${suelto(san)}x`, suelto(san), suelto(san).length + 1, null)).toEqual({ valor: san, cursor: 30 });
    expect(P.nombreEscrito(suelto('Promoción xde San Valentín 2027'), san, 12, null)).toEqual({ valor: san, cursor: 10 });
    // Los espacios dobles cuentan, como siempre.
    expect(P.nombreEscrito(`a  ${'b'.repeat(28)}`, '', 31, null).valor).toBe(`a  ${'b'.repeat(27)}`);
  });

  it('el campo de un nombre largo de antes llega a 40: si no, lo cortaría', () => {
    expect(P.nombreEscrito(`${viejo.nombre}ab`, viejo.nombre, 40, viejo).valor).toBe(`${viejo.nombre}ab`);
    expect(P.nombreEscrito(`${viejo.nombre}abc`, viejo.nombre, 41, viejo).valor).toBe(`${viejo.nombre}ab`);
  });

  it('uno largo de antes no se bloquea; si se cambia y sigue largo, sí', () => {
    expect(P.nombreLargo(con(viejo.nombre, viejo), viejo)).toBe(false);
    expect(P.nombreLargo(con(` ${viejo.nombre} `, viejo), viejo)).toBe(false);
    expect(P.nombreLargo(con('Promoción de regreso a clases enero', viejo), viejo)).toBe(true);
    expect(P.nombreLargo(con('Promoción de regreso a clases', viejo), viejo)).toBe(false);
    expect(P.nombreLargo(con('a'.repeat(31), null), null)).toBe(true);
    expect(P.eraLargo(viejo)).toBe(true);
    expect(P.eraLargo(paq())).toBe(false);
    expect(P.eraLargo(null)).toBe(false);
  });

  it('el botón de uno largo dice solo «Guardar»', () => {
    expect(P.textoGuardar(con(viejo.nombre, viejo))).toBe('Guardar');
    expect(P.textoGuardar(con('Promoción de San Valentín 2027', null))).toBe('Guardar promoción de San Valentín 2027');
  });

  it('los textos, como en el dibujo', () => {
    expect(P.HAY_TOPE).toBe('Hay 10 a la venta, que es el tope. Para vender otro, deja de vender uno.');
    expect(P.SALE_CORTADO).toBe('Pasa de 30 letras: en Caja sale cortado.');
    expect(P.NOMBRE_LARGO).toBe('El nombre va hasta 30 letras.');
    expect(P.ACORTA_NOMBRE).toBe('Acorta el nombre');
  });
});

describe('Paquetes: la hoja', () => {
  it('lo que se lee de los campos (lo que no se entiende va como NaN y contesta el servidor)', () => {
    expect(P.leerPesos('$2,100')).toBe(210000);
    expect(P.leerPesos(' 1450 ')).toBe(145000);
    expect(P.leerPesos('99.50')).toBe(9950);
    expect(P.leerPesos('mil')).toBeNaN();
    expect(P.leerEntero('12')).toBe(12);
    expect(P.leerEntero('1.5')).toBeNaN();
    expect(P.leerEntero('')).toBeNaN();
  });

  it('lo que se manda: la muestra siempre de 1 y sin recomendar; el Ilimitado sin límite (duda nueva 6)', () => {
    const f = { ...P.formaDe(paq()), precio: '2,200', vigencia: '45' };
    expect(P.datosDe(f, paq())).toEqual({ nombre: '12 clases', subtitulo: '', precioCents: 220000, clases: 12, vigenciaDias: 45, recomendado: false });
    const muestra = paq({ nombre: 'Clase muestra', clases: 1, muestra: true });
    expect(P.datosDe({ ...P.formaDe(muestra), recomendado: true }, muestra)).toMatchObject({ clases: 1, recomendado: false });
    const ili = paq({ nombre: 'Ilimitado', clases: null });
    expect(P.formaDe(ili).clases).toBe('Sin límite');
    expect(P.datosDe(P.formaDe(ili), ili).clases).toBeNull();
    expect(P.datosDe(P.formaDe(null), null)).toMatchObject({ nombre: '', precioCents: Number.NaN, clases: Number.NaN });
  });

  it('lo de antes, para «Deshacer»: los mismos datos que tenía, con su id', () => {
    const p = paq({ subtitulo: 'Sin compromiso', recomendado: true });
    expect(P.datosDeAntes(p)).toEqual({ id: 'a', nombre: '12 clases', subtitulo: 'Sin compromiso', precioCents: 210000, clases: 12, vigenciaDias: 30, recomendado: true });
  });

  it('si cambió algo, el botón, lo de bajo el título y los avisos', () => {
    expect(P.hayCambios(P.formaDe(paq()), paq())).toBe(false);
    expect(P.hayCambios({ ...P.formaDe(paq()), precio: '2100' }, paq())).toBe(false);
    expect(P.hayCambios({ ...P.formaDe(paq()), nombre: ' 12  clases ' }, paq())).toBe(false);
    expect(P.hayCambios({ ...P.formaDe(paq()), recomendado: true }, paq())).toBe(true);
    expect(P.puedeGuardar(P.formaDe(null))).toBe(false);
    expect(P.textoGuardar({ ...P.formaDe(null), nombre: 'Promoción de enero' })).toBe('Guardar promoción de enero');
    expect(P.bajoTituloDe(null)).toBe('Se empieza a vender al guardarlo.');
    expect(P.bajoTituloDe(paq())).toBe('14 alumnas lo tienen hoy; lo suyo no cambia.');
    expect(P.bajoTituloDe(paq({ alumnas: 1 }))).toBe('1 alumna lo tiene hoy; lo suyo no cambia.');
    expect(P.bajoTituloDe(paq({ muestra: true, alumnas: 3 }))).toBe('Es la clase muestra · 3 alumnas lo tienen hoy; lo suyo no cambia.');
    expect(P.bajoTituloDe(paq({ muestra: true, alumnas: 0 }))).toBe('Es la clase muestra.');
    expect(P.bajoTituloDe(paq({ alumnas: 0 }))).toBeUndefined();
    expect(P.preguntaQuitar('Clase suelta')).toBe('¿Dejar de vender clase suelta?');
    expect(P.listoCreado('Promoción de enero')).toBe('Listo. Promoción de enero ya se vende en la app y en la web.');
    expect(P.listoCambiado('12 clases')).toBe('Listo. 12 clases ya cambió en la app y en la web.');
    expect(P.listoFuera('12 clases')).toBe('Listo. 12 clases ya no se vende.');
    expect(P.listoOtraVez('12 clases')).toBe('Listo. 12 clases se vende otra vez.');
    expect(P.campoDelError('precioCents')).toBe('precio');
    expect(P.campoDelError(undefined)).toBeNull();
  });

  it('bloque 13: la pregunta con varias, una y ninguna; el renglón del recomendado; dónde va el error de un campo', () => {
    expect(P.siguenUsandolo(14)).toBe('Ellas lo siguen usando hasta que venza.');
    expect(P.siguenUsandolo(1)).toBe('Ella lo sigue usando hasta que venza.');
    expect(P.siguenUsandolo(0)).toBe('Nadie lo tiene hoy.');
    expect(P.detalleRecomendado(true)).toBe('La clase muestra no puede serlo');
    expect(P.detalleRecomendado(false)).toBe('Solo uno a la vez');
    expect(P.enLaFila('precio')).toBe(true);
    expect(P.enLaFila('vigencia')).toBe(true);
    expect(P.enLaFila('nombre')).toBe(false);
  });
});

/**
 * «Deshacer» contra un servidor de mentiras que se porta como el de la 2b (`cambiarPaquete` y `ponerALaVenta`): la marca de
 * cada paquete cambia al guardarlo, una marca vieja no se acepta (tampoco la de `recomendadoA`, el otro paquete que el
 * guardado toca), y marcar uno como el recomendado se la quita a los demás. Un guardado va entero o no va.
 * Anota cada guardado (`cambiar:<id>` y `vender:<id>`) y puede hacer fallar el que se le pida.
 */
function servidor(inicial: PaqueteAjuste[]) {
  let lista = inicial.map((p) => ({ ...p }));
  let n = 0;
  const pasos: string[] = [];
  const fallar = new Set<string>();
  const nueva = () => `m${++n}`;
  const lee = () => ({ paquetes: lista.map((p) => ({ ...p })) });
  const no = (paso: string) => fallar.has(paso) && { ok: false as const, message: 'No se pudo guardar. Revisa tu internet e intenta de nuevo.' };
  const mientras = { ok: false as const, message: 'Alguien cambió esto mientras lo veías.' };
  const acciones: P.AccionesDeshacer = {
    leer: async () => ({ ok: true, data: lee() }),
    cambiar: async (d) => {
      const paso = `cambiar:${d.id}`;
      pasos.push(paso);
      const f = no(paso);
      if (f) return f;
      const p = lista.find((x) => x.id === d.id);
      if (!p || p.marca !== d.marca) return mientras;
      const a = d.recomendadoA;
      if (a && lista.find((x) => x.id === a.id)?.marca !== a.marca) return mientras;
      if (a) lista = lista.map((x) => (x.id === a.id ? { ...x, recomendado: true, marca: nueva() } : x.recomendado ? { ...x, recomendado: false } : x));
      lista = lista.map((x) => {
        if (x.id === d.id) return { ...x, nombre: d.nombre, subtitulo: d.subtitulo, precioCents: d.precioCents, clases: d.clases, vigenciaDias: d.vigenciaDias, recomendado: d.recomendado, aLaVenta: d.aLaVenta ?? x.aLaVenta, marca: nueva() };
        return d.recomendado && x.recomendado ? { ...x, recomendado: false, marca: nueva() } : x;
      });
      return { ok: true, data: lee() };
    },
    vender: async (d) => {
      const paso = `vender:${d.id}`;
      pasos.push(paso);
      const f = no(paso);
      if (f) return f;
      const p = lista.find((x) => x.id === d.id);
      if (!p || p.marca !== d.marca) return mientras;
      lista = lista.map((x) => (x.id === d.id ? { ...x, aLaVenta: d.aLaVenta, marca: nueva() } : x));
      return { ok: true, data: lee() };
    },
  };
  return { acciones, pasos, fallar, de: (id: string) => lista.find((x) => x.id === id)!, poner: (id: string, x: Partial<PaqueteAjuste>) => void (lista = lista.map((p) => (p.id === id ? { ...p, ...x, marca: nueva() } : p))) };
}

describe('Paquetes: «Deshacer»', () => {
  const ocho = paq({ id: 'ocho', nombre: '8 clases', precioCents: 145000, clases: 8, marca: 'm-ocho' });
  const doce = paq({ id: 'doce', recomendado: true, marca: 'm-doce' });
  const dieciseis = paq({ id: 'dieciseis', nombre: '16 clases', precioCents: 265000, clases: 16, vigenciaDias: 45, marca: 'm-16' });

  /** Lo que pasa al guardar «8 clases» como el recomendado, con otro precio, y dejar de venderlo (revisión C4, M1). */
  function ochoRecomendadoYFuera() {
    const s = servidor([ocho, doce, dieciseis]);
    s.poner('ocho', { precioCents: 160000, recomendado: true, aLaVenta: false });
    s.poner('doce', { recomendado: false });
    return s;
  }

  it('lo regresa todo en un solo guardado: el recomendado, a la venta y los valores', async () => {
    const s = ochoRecomendadoYFuera();
    const r = await P.deshacerPaquete(s.acciones, { antes: ocho, marca: s.de('ocho').marca, recomendadoId: 'doce', cambio: true, quitado: true });
    expect(r.ok).toBe(true);
    expect(s.pasos).toEqual(['cambiar:ocho']);
    expect(s.de('ocho')).toMatchObject({ precioCents: 145000, recomendado: false, aLaVenta: true });
    expect(s.de('doce').recomendado).toBe(true);
  });

  it('si alguien guarda este justo antes de que el recomendado vuelva al de antes: choca y no se toca a ninguno (revisión de los arreglos, M1)', async () => {
    const s = ochoRecomendadoYFuera();
    const marca = s.de('ocho').marca;
    // «Deshacer» ya leyó la lista con «8 clases» intacto; en la ida y vuelta, otra persona le cambia el precio.
    const leer = s.acciones.leer;
    const acciones: P.AccionesDeshacer = {
      ...s.acciones,
      leer: async () => {
        const l = await leer();
        s.poner('ocho', { precioCents: 170000 });
        return l;
      },
    };
    const r = await P.deshacerPaquete(acciones, { antes: ocho, marca, recomendadoId: 'doce', cambio: true, quitado: true });
    expect(r).toEqual({ ok: false, message: 'Alguien cambió esto mientras lo veías.' });
    expect(s.pasos).toEqual(['cambiar:ocho']);
    expect(s.de('ocho')).toMatchObject({ precioCents: 170000, recomendado: true, aLaVenta: false });
    expect(s.de('doce').recomendado).toBe(false);
  });

  it('si alguien marcó a un tercero después de que este pasó a ser el recomendado, a este le cambió algo: choque, y se queda el tercero', async () => {
    const s = servidor([ocho, doce, dieciseis]);
    s.poner('ocho', { recomendado: true, precioCents: 160000 });
    s.poner('doce', { recomendado: false });
    const marca = s.de('ocho').marca;
    // Otra persona marca «16 clases» en los 7 s del aviso (el servidor se la quita a «8 clases»).
    s.poner('ocho', { recomendado: false });
    s.poner('dieciseis', { recomendado: true });
    const r = await P.deshacerPaquete(s.acciones, { antes: ocho, marca, recomendadoId: 'doce', cambio: true, quitado: false });
    expect(r).toEqual({ ok: false, message: 'Alguien cambió esto mientras lo veías.' });
    // Lo único que se mandó fue el guardado de este, con la marca del guardado: el servidor no lo aceptó.
    expect(s.pasos).toEqual(['cambiar:ocho']);
    expect(s.de('ocho').precioCents).toBe(160000);
    expect(s.de('dieciseis').recomendado).toBe(true);
    expect(s.de('doce').recomendado).toBe(false);
    expect(s.de('ocho').recomendado).toBe(false);
  });

  it('si a este le quitaron la marca y alguien marcó a otro mientras, ese otro se queda con ella (revisión C4, B6)', async () => {
    const s = servidor([ocho, doce, dieciseis]);
    // Gerencia A apaga «Es el recomendado» de «12 clases» y le cambia el precio…
    s.poner('doce', { recomendado: false, precioCents: 220000 });
    const marca = s.de('doce').marca;
    // …y, en los 7 s del aviso, Gerencia B marca «16 clases» (a «12 clases» no le cambia nada: ya no lo era).
    s.poner('dieciseis', { recomendado: true });
    const r = await P.deshacerPaquete(s.acciones, { antes: doce, marca, recomendadoId: 'doce', cambio: true, quitado: false });
    expect(r.ok).toBe(true);
    expect(s.de('dieciseis').recomendado).toBe(true);
    expect(s.de('doce')).toMatchObject({ recomendado: false, precioCents: 210000 });
  });

  it('si nadie marcó a otro, este vuelve a ser el recomendado', async () => {
    const s = servidor([ocho, doce, dieciseis]);
    s.poner('doce', { recomendado: false });
    await P.deshacerPaquete(s.acciones, { antes: doce, marca: s.de('doce').marca, recomendadoId: 'doce', cambio: true, quitado: false });
    expect(s.de('doce').recomendado).toBe(true);
  });

  it('si falla, sale el error y nada queda a medias: ni el recomendado (revisión C4, B5; revisión de F6)', async () => {
    const s = ochoRecomendadoYFuera();
    s.fallar.add('cambiar:ocho');
    const r = await P.deshacerPaquete(s.acciones, { antes: ocho, marca: s.de('ocho').marca, recomendadoId: 'doce', cambio: true, quitado: true });
    expect(r).toEqual({ ok: false, message: 'No se pudo guardar. Revisa tu internet e intenta de nuevo.' });
    expect(s.pasos).toEqual(['cambiar:ocho']);
    expect(s.de('doce').recomendado).toBe(false);
    expect(s.de('ocho')).toMatchObject({ recomendado: true, aLaVenta: false, precioCents: 160000 });
  });

  /*
   * Spec del panel, sección 9, «Dos personas cambian lo mismo» (revisión de la rama E6, Importante 2): «Deshacer» manda lo de
   * antes con la marca de su propio guardado, no con la que lee al deshacer. Si alguien guardó en medio, el servidor choca.
   */
  it('si otra persona cambió la vigencia entre el guardado y «Deshacer», no se pisa: sale el choque', async () => {
    const s = servidor([ocho, doce, dieciseis]);
    // Gerencia A sube «12 clases» de $2,100 a $2,300…
    s.poner('doce', { precioCents: 230000 });
    const marca = s.de('doce').marca;
    // …y, en los 7 s del aviso, Gerencia B le cambia la vigencia de 30 a 45 días.
    s.poner('doce', { vigenciaDias: 45 });
    const r = await P.deshacerPaquete(s.acciones, { antes: doce, marca, recomendadoId: 'doce', cambio: true, quitado: false });
    expect(r).toEqual({ ok: false, message: 'Alguien cambió esto mientras lo veías.' });
    expect(s.de('doce')).toMatchObject({ precioCents: 230000, vigenciaDias: 45, recomendado: true });
  });

  it('si dejó de venderlo y otra persona le cambió algo, «Deshacer» no lo vuelve a vender ni pisa: sale el choque', async () => {
    const s = servidor([ocho, doce, dieciseis]);
    s.poner('ocho', { aLaVenta: false });
    const marca = s.de('ocho').marca;
    s.poner('ocho', { precioCents: 150000 });
    const r = await P.deshacerPaquete(s.acciones, { antes: ocho, marca, recomendadoId: 'doce', cambio: false, quitado: true });
    expect(r).toEqual({ ok: false, message: 'Alguien cambió esto mientras lo veías.' });
    expect(s.pasos).toEqual(['vender:ocho']);
    expect(s.de('ocho')).toMatchObject({ aLaVenta: false, precioCents: 150000 });
  });

  it('si este pasó a ser el recomendado y otra persona le cambió algo, la marca no vuelve al de antes: sale el choque', async () => {
    const s = servidor([ocho, doce, dieciseis]);
    s.poner('ocho', { recomendado: true });
    s.poner('doce', { recomendado: false });
    const marca = s.de('ocho').marca;
    s.poner('ocho', { vigenciaDias: 60 });
    const r = await P.deshacerPaquete(s.acciones, { antes: ocho, marca, recomendadoId: 'doce', cambio: true, quitado: false });
    expect(r).toEqual({ ok: false, message: 'Alguien cambió esto mientras lo veías.' });
    // Nada se mandó a «12 clases»: sigue uno solo recomendado, el de ahora.
    expect(s.pasos).toEqual(['cambiar:ocho']);
    expect(s.de('doce').recomendado).toBe(false);
    expect(s.de('ocho')).toMatchObject({ recomendado: true, vigenciaDias: 60 });
  });

  it('sin choque, «Deshacer» de dejar de venderlo y de un cambio lo regresa todo', async () => {
    const s = servidor([ocho, doce, dieciseis]);
    s.poner('ocho', { precioCents: 150000 });
    s.poner('ocho', { aLaVenta: false });
    const r = await P.deshacerPaquete(s.acciones, { antes: ocho, marca: s.de('ocho').marca, recomendadoId: 'doce', cambio: true, quitado: true });
    expect(r.ok).toBe(true);
    expect(s.pasos).toEqual(['cambiar:ocho']);
    expect(s.de('ocho')).toMatchObject({ aLaVenta: true, precioCents: 145000 });
  });
});

describe('Paquetes que ya no se venden y eliminar (crítica 1, F5)', () => {
  it('cuántas lo tienen, corto, para la lista de abajo', () => {
    expect(P.tienenTexto(0)).toBe('Nadie lo tiene');
    expect(P.tienenTexto(1)).toBe('1 lo tiene');
    expect(P.tienenTexto(4)).toBe('4 lo tienen');
  });
  it('bajo el título de uno que ya no se vende: lo usan hasta que venza', () => {
    expect(P.bajoTituloDe(paq({ aLaVenta: false, alumnas: 4 }))).toBe('4 alumnas lo usan hasta que venza.');
    expect(P.bajoTituloDe(paq({ aLaVenta: false, alumnas: 1 }))).toBe('1 alumna lo usa hasta que venza.');
    expect(P.bajoTituloDe(paq({ aLaVenta: false, alumnas: 0 }))).toBeUndefined();
    expect(P.bajoTituloDe(paq({ aLaVenta: false, muestra: true, alumnas: 2 }))).toBe('Es la clase muestra · 2 alumnas lo usan hasta que venza.');
  });
  it('«Eliminar» solo si nunca se vendió y no es la clase muestra', () => {
    expect(P.puedeEliminar(paq())).toBe(true);
    expect(P.puedeEliminar(paq({ seVendio: true }))).toBe(false);
    expect(P.puedeEliminar(paq({ muestra: true }))).toBe(false);
  });
  it('la pregunta y su «Listo»', () => {
    expect(P.preguntaEliminar('Promoción de verano')).toBe('¿Eliminar promoción de verano?');
    expect(P.SE_BORRA).toBe('Se borra para siempre.');
    expect(P.listoEliminado('Promoción de verano')).toBe('Listo. Promoción de verano ya no existe.');
    expect(P.YA_NO_SE_VENDEN).toBe('Ya no se venden');
  });
});

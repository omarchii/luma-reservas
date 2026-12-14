import { describe, expect, it } from 'vitest';
import type { PaqueteAjuste } from '@/lib/equipo/paquetes';
import * as P from '@/lib/panel/ajustes/paquetes';

const paq = (x: Partial<PaqueteAjuste> = {}): PaqueteAjuste => ({
  id: 'a', nombre: '12 clases', subtitulo: '', precioCents: 210000, clases: 12, vigenciaDias: 30, recomendado: false, muestra: false, aLaVenta: true, orden: 1, alumnas: 14, marca: 'm', ...x,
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
 * cada paquete cambia al guardarlo, una marca vieja no se acepta, y marcar uno como el recomendado se la quita a los demás.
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
      lista = lista.map((x) => {
        if (x.id === d.id) return { ...x, nombre: d.nombre, subtitulo: d.subtitulo, precioCents: d.precioCents, clases: d.clases, vigenciaDias: d.vigenciaDias, recomendado: d.recomendado, marca: nueva() };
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

  it('lo regresa todo, en el orden marca → vender → valores', async () => {
    const s = ochoRecomendadoYFuera();
    const r = await P.deshacerPaquete(s.acciones, { antes: ocho, recomendadoId: 'doce', cambio: true, quitado: true });
    expect(r.ok).toBe(true);
    expect(s.pasos).toEqual(['cambiar:doce', 'vender:ocho', 'cambiar:ocho']);
    expect(s.de('ocho')).toMatchObject({ precioCents: 145000, recomendado: false, aLaVenta: true });
    expect(s.de('doce').recomendado).toBe(true);
  });

  it('si alguien marcó a un tercero después de que este pasó a ser el recomendado, se queda el tercero', async () => {
    const s = servidor([ocho, doce, dieciseis]);
    s.poner('ocho', { recomendado: true });
    s.poner('doce', { recomendado: false });
    // Otra persona marca «16 clases» en los 7 s del aviso.
    s.poner('ocho', { recomendado: false });
    s.poner('dieciseis', { recomendado: true });
    await P.deshacerPaquete(s.acciones, { antes: ocho, recomendadoId: 'doce', cambio: true, quitado: false });
    expect(s.de('dieciseis').recomendado).toBe(true);
    expect(s.de('doce').recomendado).toBe(false);
    expect(s.de('ocho').recomendado).toBe(false);
  });

  it('si a este le quitaron la marca y alguien marcó a otro mientras, ese otro se queda con ella (revisión C4, B6)', async () => {
    const s = servidor([ocho, doce, dieciseis]);
    // Gerencia A apaga «Es el recomendado» de «12 clases» y le cambia el precio…
    s.poner('doce', { recomendado: false, precioCents: 220000 });
    // …y, en los 7 s del aviso, Gerencia B marca «16 clases».
    s.poner('dieciseis', { recomendado: true });
    const r = await P.deshacerPaquete(s.acciones, { antes: doce, recomendadoId: 'doce', cambio: true, quitado: false });
    expect(r.ok).toBe(true);
    expect(s.de('dieciseis').recomendado).toBe(true);
    expect(s.de('doce')).toMatchObject({ recomendado: false, precioCents: 210000 });
  });

  it('si nadie marcó a otro, este vuelve a ser el recomendado', async () => {
    const s = servidor([ocho, doce, dieciseis]);
    s.poner('doce', { recomendado: false });
    await P.deshacerPaquete(s.acciones, { antes: doce, recomendadoId: 'doce', cambio: true, quitado: false });
    expect(s.de('doce').recomendado).toBe(true);
  });

  it('si falla un paso del medio, los siguientes no se mandan, lo anterior se queda y sale el error (revisión C4, B5)', async () => {
    const s = ochoRecomendadoYFuera();
    s.fallar.add('vender:ocho');
    const r = await P.deshacerPaquete(s.acciones, { antes: ocho, recomendadoId: 'doce', cambio: true, quitado: true });
    expect(r).toEqual({ ok: false, message: 'No se pudo guardar. Revisa tu internet e intenta de nuevo.' });
    expect(s.pasos).toEqual(['cambiar:doce', 'vender:ocho']);
    // Lo de antes se quedó: «12 clases» ya es el recomendado (nunca dos, nunca ninguno).
    expect(s.de('doce').recomendado).toBe(true);
    expect(s.de('ocho')).toMatchObject({ recomendado: false, aLaVenta: false, precioCents: 160000 });
  });

  it('si falla el primero, no se manda nada más', async () => {
    const s = ochoRecomendadoYFuera();
    s.fallar.add('cambiar:doce');
    const r = await P.deshacerPaquete(s.acciones, { antes: ocho, recomendadoId: 'doce', cambio: true, quitado: true });
    expect(r.ok).toBe(false);
    expect(s.pasos).toEqual(['cambiar:doce']);
    expect(s.de('ocho')).toMatchObject({ recomendado: true, aLaVenta: false, precioCents: 160000 });
  });
});

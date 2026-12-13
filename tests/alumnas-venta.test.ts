import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { PaqueteParaVender } from '@/lib/equipo/para-vender';
import { PAGOS_NO_SUMAN, PAQUETE_CAMBIO, PRECIO_CAMBIO, VENTA_REPETIDA, paqueteSchema } from '@/lib/equipo/ventas';
import { MUESTRA_YA_USADA, muestraOtraCuenta } from '@/lib/booking/muestra';
import { PAGO_VACIO, elegirCortesia } from '@/lib/panel/alumnas/pago';
import {
  YA_QUEDO, abajoDeLaBoleta, abajoDeLaClase, armarPaquete, cuandoEmpieza, esDeLaMuestra, esVentaRepetida, esperaSuTurno, loQueLeQueda,
  noSePudo, nuevoAltaId, nuevoVentaId, pagoAlEmpezar, paqueteElegido, pideReleer, queSeLleva, textoListoRecibida, textoListoVenta,
  venceEl, yaLoTenia, type ConPaquete, ligaAPaquetes, titulosDeVenta, bajoTituloDeVenta, avisoVentaGuardada,
} from '@/lib/panel/alumnas/venta';

const fuente = (ruta: string) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');
const paquete = (key: string, cambia: Partial<PaqueteParaVender> = {}): PaqueteParaVender => ({
  key, name: `${key} clases`, classes: 12, validityDays: 30, priceCents: 210000, isTrial: false, recommended: false, yaLaTomo: false, conOtraCuenta: null, ...cambia,
});
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const EFECTIVO = { cortesia: false as const, precioVisto: 210000, pagos: [{ method: 'efectivo' as const, amountCents: 210000 }] };

describe('armar lo que se vende (plan de Alumnas, tarea 2)', () => {
  it('nuevoVentaId y nuevoAltaId: un uuid nuevo cada vez (cada apertura de la hoja, uno)', () => {
    const ids = [...Array.from({ length: 100 }, nuevoVentaId), ...Array.from({ length: 100 }, nuevoAltaId)];
    expect(ids.every((x) => UUID.test(x))).toBe(true);
    expect(new Set(ids).size).toBe(200);
  });

  it('armarPaquete: siempre con `vio` (lo que enseñó la hoja) y el servidor lo acepta, también el Ilimitado, la muestra y la cortesía', () => {
    const id = nuevoVentaId();
    expect(armarPaquete(paquete('12'), id, EFECTIVO)).toEqual({ ventaId: id, typeKey: '12', vio: { clases: 12, vigenciaDias: 30 }, pago: EFECTIVO });
    const ilimitado = armarPaquete(paquete('ilimitado', { classes: null, validityDays: 30, priceCents: 340000 }), id, { cortesia: true });
    expect(ilimitado.vio).toEqual({ clases: null, vigenciaDias: 30 });
    const muestra = armarPaquete(paquete('muestra', { classes: 1, validityDays: 30, isTrial: true }), id, EFECTIVO);
    for (const p of [armarPaquete(paquete('12'), id, EFECTIVO), ilimitado, muestra]) expect(paqueteSchema.safeParse(p).success).toBe(true);
  });

  it('pideReleer: las tres frases del servidor que piden volver a leer los paquetes, ni una más', () => {
    expect(fuente('src/lib/equipo/ventas.ts')).toContain("'Ese paquete ya no se vende.'");
    for (const m of [PRECIO_CAMBIO, PAQUETE_CAMBIO, 'Ese paquete ya no se vende.']) expect(pideReleer(m), m).toBe(true);
    for (const m of [PAGOS_NO_SUMAN, VENTA_REPETIDA, 'Revisa los datos.', muestraOtraCuenta('Ana López'), MUESTRA_YA_USADA, '', 'ese paquete ya no se vende.']) {
      expect(pideReleer(m), m).toBe(false);
    }
  });

  it('paqueteElegido: solo si sigue en la lista y se puede vender (no la muestra que ya tomó)', () => {
    const ps = [paquete('muestra', { isTrial: true, classes: 1, yaLaTomo: true }), paquete('12'), paquete('3', { classes: 3 })];
    expect(paqueteElegido(ps, null)).toBeNull();
    expect(paqueteElegido(ps, 'muestra')).toBeNull();
    expect(paqueteElegido(ps, 'ya-no-esta')).toBeNull();
    expect(paqueteElegido(ps, '3')).toBe(ps[2]);
    expect(paqueteElegido([], '12')).toBeNull();
  });
});

describe('lo que llega al navegador (regla del marco)', () => {
  // Cada `import` o `export … from` que no es `type`: el módulo que trae valores.
  const valores = (texto: string) => [...texto.matchAll(/^\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]/gm)].map((m) => m[1]);

  it('los tres archivos del dinero solo traen tipos del servidor (ni la base, ni `@/lib/equipo`, ni `@/lib/alumna`)', () => {
    expect(valores(fuente('src/lib/formato-dinero.ts'))).toEqual([]);
    expect(valores(fuente('src/lib/panel/alumnas/pago.ts'))).toEqual(['@/lib/formato-dinero']);
    expect(valores(fuente('src/lib/panel/alumnas/venta.ts'))).toEqual(['@/lib/booking/time', '@/lib/formato-dinero', '@/lib/panel/alumnas/pago']);
    for (const r of ['src/lib/formato-dinero.ts', 'src/lib/panel/alumnas/pago.ts', 'src/lib/panel/alumnas/venta.ts']) {
      expect(fuente(r), r).not.toMatch(/\bimport\(|\brequire\(/);
    }
    // La regla atrapa lo que debe atrapar.
    expect(valores("import { db } from '@/db';\nimport type { Pago } from '@/lib/equipo/ventas';\nimport 'server-only';")).toEqual(['@/db', 'server-only']);
  });
});

describe('lo que dicen las hojas que venden (tarea 4; lo usan también la 9, la 13 y la 14)', () => {
  const HOY = '2026-12-09'; // miércoles
  const DOCE = paquete('12'); // «12 clases», 30 días, $2,100
  const sin: ConPaquete = { paquete: null, enFila: [], porEmpezar: [] };
  const ocho = { id: 'p1', name: '8 clases', classes: 8, startsOn: '2026-11-15', expiresOn: '2026-12-14', vencido: false, quedan: 8, circulos: [] };
  const conOcho: ConPaquete = { ...sin, paquete: ocho };
  const soloEnFila: ConPaquete = { ...sin, enFila: [{ id: 'f1', name: '8 clases', classes: 8, startsOn: '2026-12-20', expiresOn: '2027-01-19' }] };
  /** Uno dado con su fecha que aún no empieza (`Ficha.porEmpezar`, con `quedan` de la tarea 1); `null` = Ilimitado. */
  const porEmpezar = (quedan: number | null): ConPaquete => ({
    ...sin, porEmpezar: [{ id: 'e1', name: '8 clases', classes: quedan === null ? null : 8, startsOn: '2026-12-20', expiresOn: '2027-01-19', quedan, circulos: [] }],
  });
  const pk = (c: Partial<PaqueteParaVender> = {}) => paquete('p8', { name: 'Paquete 8', classes: 8, ...c });
  const MUESTRA = pk({ name: 'Clase muestra', classes: 1, isTrial: true });

  it('lo que le queda, bajo el título (p2-linea.js:283)', () => {
    expect(loQueLeQueda(sin, HOY)).toBe('Hoy no le quedan clases.');
    expect(loQueLeQueda(conOcho, HOY)).toBe('Le quedan 8 clases, hasta el 14 dic.');
    expect(loQueLeQueda({ ...sin, paquete: { ...ocho, quedan: 1 } }, HOY)).toBe('Le queda 1 clase, hasta el 14 dic.');
    expect(loQueLeQueda({ ...sin, paquete: { ...ocho, quedan: 0, vencido: true, expiresOn: '2026-12-01' } }, HOY)).toBe('Hoy no le quedan clases.');
    expect(loQueLeQueda({ ...sin, paquete: { ...ocho, name: 'Ilimitado', classes: null, quedan: null } }, HOY)).toBe('Tiene Ilimitado, hasta el 14 dic.');
  });

  it('bajo el título: lo que le queda al vender; con solo cortesía, nada y «Empieza …» en todos los anchos (lo apartado, G, `g-cort`)', () => {
    expect(bajoTituloDeVenta({ vender: true, cortesia: true }, conOcho, HOY)).toEqual({ bajoTitulo: 'Le quedan 8 clases, hasta el 14 dic.', apoyoSiempre: false });
    expect(bajoTituloDeVenta({ vender: true, cortesia: false }, sin, HOY)).toEqual({ bajoTitulo: 'Hoy no le quedan clases.', apoyoSiempre: false });
    expect(bajoTituloDeVenta({ vender: false, cortesia: true }, conOcho, HOY)).toEqual({ bajoTitulo: undefined, apoyoSiempre: true });
  });
  it('cuándo vence, cuándo empieza y el «Listo» de la ficha: el día que guarda el servidor (`addDays(hoy, días)`, packages.ts:57; ese día todavía vale), con las fechas del dibujo (`fl` y `fc`, p2-linea.js:11-12; p6-linea.js:278)', () => {
    expect(venceEl(DOCE, HOY)).toBe('Vence el viernes 8 de enero');
    expect(venceEl(pk({ validityDays: 1 }), HOY)).toBe('Vence el jueves 10 de diciembre'); // como el servidor: vale hoy y mañana
    expect(cuandoEmpieza(sin, DOCE, HOY)).toBe('Empieza hoy y vence el viernes 8 de enero.');
    expect(abajoDeLaBoleta(sin, DOCE, HOY)).toBe('Vence el viernes 8 de enero');
    expect(textoListoVenta('Karla', sin, DOCE, HOY)).toBe('Listo. Karla tiene 12 clases, hasta el 8 ene.');
    expect(cuandoEmpieza(conOcho, DOCE, HOY)).toBe('Empieza cuando se le acabe el que tiene.');
    expect(abajoDeLaBoleta(conOcho, DOCE, HOY)).toBe('Empieza cuando se le acabe el que tiene');
    expect(textoListoVenta('Karla', conOcho, DOCE, HOY)).toBe('Listo. Karla ya tiene su siguiente paquete: 12 clases.');
    expect(textoListoVenta('Karla', soloEnFila, DOCE, HOY)).toBe('Listo. Karla ya tiene su siguiente paquete: 12 clases.');
  });
  it('quién espera su turno: la regla de la fila del servidor (`grantPackageTx`, packages.ts:46; `ultimoDeLaFila`, fila.ts:44-49)', () => {
    expect(esperaSuTurno(sin, DOCE, HOY)).toBe(false);
    expect(esperaSuTurno(conOcho, DOCE, HOY)).toBe(true);
    expect(esperaSuTurno({ ...sin, paquete: { ...ocho, quedan: 0 } }, DOCE, HOY)).toBe(false); // ya no le quedan
    expect(esperaSuTurno({ ...sin, paquete: { ...ocho, name: 'Ilimitado', classes: null, quedan: null } }, DOCE, HOY)).toBe(true);
    expect(esperaSuTurno(soloEnFila, DOCE, HOY)).toBe(true);
    // Uno por empezar con clases (o Ilimitado) también hace fila; sin clases, no.
    expect(esperaSuTurno(porEmpezar(8), DOCE, HOY)).toBe(true);
    expect(esperaSuTurno(porEmpezar(null), DOCE, HOY)).toBe(true);
    expect(esperaSuTurno(porEmpezar(0), DOCE, HOY)).toBe(false);
    expect(cuandoEmpieza(porEmpezar(8), DOCE, HOY)).toBe('Empieza cuando se le acabe el que tiene.');
    // La muestra nunca hace fila: empieza hoy aunque tenga un paquete.
    expect(esperaSuTurno(conOcho, MUESTRA, HOY)).toBe(false);
    expect(cuandoEmpieza(conOcho, MUESTRA, HOY)).toBe('Empieza hoy y vence el viernes 8 de enero.');
    expect(textoListoVenta('Karla', conOcho, MUESTRA, HOY)).toBe('Listo. Karla tiene clase muestra, hasta el 8 ene.');
  });
  it('al recibir: la clase en la boleta, lo que se lleva y su «Listo» (spec 6.2; p2-linea.js:322 y 328; p6-linea.js:294 y 299)', () => {
    expect(abajoDeLaClase({ localDate: HOY, time: '10:00' }, 4, HOY)).toBe('Hoy, 10:00 AM · lugar 4');
    expect(abajoDeLaClase({ localDate: '2026-12-10', time: '19:00' }, 2, HOY)).toMatch(/^\S.*, 7:00 PM · lugar 2$/);
    expect(queSeLleva(pk())).toBe('un paquete de 8 clases');
    expect(queSeLleva(pk({ classes: 1 }))).toBe('un paquete de 1 clase');
    expect(queSeLleva(pk({ name: 'Clase muestra', classes: 1, isTrial: true }))).toBe('Clase muestra');
    expect(queSeLleva(pk({ name: 'Ilimitado', classes: null }))).toBe('Ilimitado');
    expect(textoListoRecibida('Regina', pk(), 4, '10:00')).toBe('Listo. Regina tiene un paquete de 8 clases y quedó en el lugar 4 de las 10:00 AM.');
    expect(textoListoRecibida('Regina', null, 4, '10:00')).toBe('Listo. Regina quedó en el lugar 4 de las 10:00 AM.');
  });
  it('los errores: los de la muestra (los del precio son de `pideReleer`) y la red caída, con lo que no se pudo (p6-linea.js:282 y 302; p2-linea.js:303 y 328)', () => {
    expect(fuente('src/lib/booking/packages.ts')).toContain("'La clase muestra es una sola vez.'");
    expect(esDeLaMuestra('La clase muestra es una sola vez.')).toBe(true);
    expect(esDeLaMuestra(muestraOtraCuenta('Ana López'))).toBe(true);
    expect(esDeLaMuestra(MUESTRA_YA_USADA)).toBe(true); // a quien vende sin «Ver las alumnas» (2026-12-09)
    expect(esDeLaMuestra(PRECIO_CAMBIO)).toBe(false);
    expect(esDeLaMuestra(PAQUETE_CAMBIO)).toBe(false);
    expect(noSePudo('guardar')).toBe('No se pudo guardar. Revisa tu internet y vuelve a intentar.');
    expect(noSePudo('dar de alta')).toBe('No se pudo dar de alta. Revisa tu internet y vuelve a intentar.');
    expect(noSePudo('reservar')).toBe('No se pudo reservar. Revisa tu internet y vuelve a intentar.');
    expect(noSePudo('vender ni reservar')).toBe('No se pudo vender ni reservar. Revisa tu internet y vuelve a intentar.');
  });
  it('la venta que ya había quedado: `VENTA_REPETIDA` se reconoce con el texto del servidor y la hoja dice otra cosa (respuesta 2 del usuario, 2026-12-09)', () => {
    expect(esVentaRepetida(VENTA_REPETIDA)).toBe(true);
    for (const m of [PRECIO_CAMBIO, PAQUETE_CAMBIO, PAGOS_NO_SUMAN, noSePudo('guardar'), 'Revisa los datos.', '', VENTA_REPETIDA.toLowerCase()]) {
      expect(esVentaRepetida(m), m).toBe(false);
    }
    expect(YA_QUEDO).toBe('Esta venta ya había quedado guardada.');
  });
  it('la venta que volvió bien ya estaba en su ficha (se volvió a abrir con la venta pendiente y la primera había quedado)', () => {
    expect(yaLoTenia(conOcho, 'p1')).toBe(true);
    expect(yaLoTenia(soloEnFila, 'f1')).toBe(true);
    expect(yaLoTenia(porEmpezar(8), 'e1')).toBe(true);
    expect(yaLoTenia(conOcho, 'nuevo')).toBe(false);
    expect(yaLoTenia(sin, 'p1')).toBe(false);
  });
  it('«¿Cómo paga?» empieza en cortesía solo si no puede vender pero sí dar cortesía', () => {
    expect(pagoAlEmpezar({ vender: true, cortesia: true })).toBe(PAGO_VACIO);
    expect(pagoAlEmpezar({ vender: true, cortesia: false })).toBe(PAGO_VACIO);
    expect(pagoAlEmpezar({ vender: false, cortesia: false })).toBe(PAGO_VACIO);
    expect(pagoAlEmpezar({ vender: false, cortesia: true })).toEqual(elegirCortesia(PAGO_VACIO, true));
  });
});

describe('lo apartado, grupo G (dibujo aprobado el 2026-12-12)', () => {
  it('los títulos: vender o, con solo cortesía, «Darle un paquete a …» y «¿Dárselo de cortesía?» (dos pasos, el $0 a la vista)', () => {
    expect(titulosDeVenta({ vender: true, cortesia: true }, 'Karla')).toEqual({ paquete: 'Venderle un paquete a Karla', pago: '¿Cómo paga Karla?', seguir: 'Seguir: cómo paga' });
    expect(titulosDeVenta({ vender: true, cortesia: false }, 'Karla')).toEqual({ paquete: 'Venderle un paquete a Karla', pago: '¿Cómo paga Karla?', seguir: 'Seguir: cómo paga' });
    expect(titulosDeVenta({ vender: false, cortesia: true }, 'Karla')).toEqual({ paquete: 'Darle un paquete a Karla', pago: '¿Dárselo de cortesía?', seguir: 'Seguir' });
  });
  it('«Ir a Paquetes» solo para quien puede cambiar los paquetes y si la pantalla de Paquetes ya existe', () => {
    const existe = [{ clave: 'paquetes', href: '/panel/ajustes/paquetes', existe: true }];
    const noExiste = [{ clave: 'paquetes', href: '/panel/ajustes/paquetes', existe: false }];
    expect(ligaAPaquetes(new Set(['paquetes.editar'] as const), existe)).toBe('/panel/ajustes/paquetes');
    expect(ligaAPaquetes(new Set(['paquetes.vender'] as const), existe)).toBeNull();
    expect(ligaAPaquetes(new Set(['ajustes.ver'] as const), existe)).toBeNull();
    expect(ligaAPaquetes(new Set(['paquetes.editar'] as const), noExiste)).toBeNull();
    expect(ligaAPaquetes(new Set(['paquetes.editar'] as const), [])).toBeNull();
  });
  it('la venta repetida dice el texto de hoy (punto 12: «Esta venta ya había quedado guardada.»)', () => {
    expect(YA_QUEDO).toBe('Esta venta ya había quedado guardada.');
  });
});

describe('la venta ya había quedado con otra forma de pago (caso 15 del dinero, opción A, aprobada el 2026-12-12)', () => {
  const en = (method: 'efectivo' | 'tarjeta' | 'transferencia') => ({ cortesia: false as const, precioVisto: 210000, pagos: [{ method, amountCents: 210000 }] });
  const quedo = (pagos: { method: 'efectivo' | 'tarjeta' | 'transferencia'; amountCents: number }[], cortesia = false) => ({ cortesia, totalCents: cortesia ? 0 : 210000, pagos });
  it('los tres del dibujo: en efectivo, en dos pagos y como cortesía', () => {
    expect(avisoVentaGuardada(quedo([{ method: 'efectivo', amountCents: 210000 }]), en('tarjeta'))).toEqual({
      titulo: 'Quedó guardada en efectivo',
      abajo: null,
      precio: '$2,100',
      renglon: 'El cambio a tarjeta no se guardó. Si pagó así, avísale a Gerencia.',
    });
    expect(avisoVentaGuardada(quedo([{ method: 'efectivo', amountCents: 100000 }, { method: 'transferencia', amountCents: 110000 }]), en('tarjeta'))).toEqual({
      titulo: 'Quedó guardada en dos pagos',
      abajo: ['$1,000 en efectivo', '$1,100 por transferencia'],
      precio: '$2,100',
      renglon: 'El cambio a tarjeta no se guardó. Si pagó así, avísale a Gerencia.',
    });
    expect(avisoVentaGuardada(quedo([], true), en('tarjeta'))).toEqual({
      titulo: 'Quedó guardada como cortesía',
      abajo: null,
      precio: '$0',
      renglon: 'El cobro con tarjeta no se guardó. Si sí pagó, avísale a Gerencia.',
    });
  });
  it('las otras formas, con sus palabras', () => {
    expect(avisoVentaGuardada(quedo([{ method: 'tarjeta', amountCents: 210000 }]), en('efectivo'))).toMatchObject({ titulo: 'Quedó guardada con tarjeta', renglon: 'El cambio a efectivo no se guardó. Si pagó así, avísale a Gerencia.' });
    expect(avisoVentaGuardada(quedo([{ method: 'transferencia', amountCents: 210000 }]), en('tarjeta'))).toMatchObject({ titulo: 'Quedó guardada por transferencia' });
    expect(avisoVentaGuardada(quedo([], true), en('transferencia'))).toMatchObject({ renglon: 'El cobro por transferencia no se guardó. Si sí pagó, avísale a Gerencia.' });
  });
  it('lo que el dibujo no trae: el aviso de arriba de siempre (null)', () => {
    expect(avisoVentaGuardada(undefined, en('tarjeta'))).toBeNull();
    expect(avisoVentaGuardada(quedo([{ method: 'efectivo', amountCents: 210000 }]), { cortesia: true })).toBeNull();
    expect(avisoVentaGuardada(quedo([{ method: 'efectivo', amountCents: 210000 }]), { cortesia: false, precioVisto: 210000, pagos: [{ method: 'tarjeta', amountCents: 100000 }, { method: 'efectivo', amountCents: 110000 }] })).toBeNull();
    expect(avisoVentaGuardada(quedo([{ method: 'efectivo', amountCents: 210000 }]), en('efectivo'))).toBeNull();
  });
});

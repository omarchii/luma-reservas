import { describe, expect, it } from 'vitest';
import { compararExports, type Accion, type Diferencia, type OpcionesComparar } from '@/lib/acuity/comparar';
import { aplicarCorreosDecididos } from '@/lib/acuity/cuentas';
import { ErrorAcuity } from '@/lib/acuity/errores';
import type { DatosAcuity, PaqueteAcuity, ReservaAcuity } from '@/lib/acuity/formato';
import { planearPaquetes, type TipoLuma } from '@/lib/acuity/paquetes';
import { pickPackage, type PackageView } from '@/lib/booking/decide';
import { addDays, daysBetween, studioDate, studioInstant } from '@/lib/booking/time';
import { datosDePrueba } from './helpers/acuity';

const C = '2026-12-30';
const HORA = 3_600_000;
/** Recepción sigue la lista el día del corte por la mañana (spec §13), con las reglas de arranque. */
const O: OpcionesComparar = { ahora: studioInstant(C, '08:00'), cancelarHoras: 6, ilimitadoPorDia: 1 };
const SIN_DESCUENTO: OpcionesComparar = { ...O, descuentaAlReservar: false };

const tipo = (key: string, classes: number | null, validityDays: number): TipoLuma => ({
  id: `t-${key}`, key, name: classes === null ? 'Ilimitado' : key === 'suelta' ? 'Clase suelta' : `${key} clases`,
  classes, validityDays, isTrial: false,
});
const TIPOS: TipoLuma[] = [tipo('suelta', 1, 30), tipo('8', 8, 30), tipo('ilimitado', null, 30)];
const MAPA: DatosAcuity['mapa'] = [
  { producto: '8 clases', tipoLuma: '8', nombreEnLuma: '', motivo: '' },
  { producto: 'Ilimitado mensual', tipoLuma: 'ilimitado', nombreEnLuma: '', motivo: '' },
  { producto: 'Promo', tipoLuma: 'no_se_trae', nombreEnLuma: '', motivo: 'Promoción vieja' },
];

/** Los datos de omisión (`P-1` de ana con 5 y la reserva `A-1` del 4 de enero a las 8:00 con él) con el mapa de aquí. */
const datos = (parcial: Partial<DatosAcuity> = {}) => datosDePrueba({ mapa: MAPA, ...parcial });
const reserva = (c: Partial<ReservaAcuity> = {}): ReservaAcuity => ({ ...datosDePrueba().reservas[0], ...c });
const paquete = (c: Partial<PaqueteAcuity> = {}): PaqueteAcuity => ({ ...datosDePrueba().paquetes[0], ...c });
const comparar = (a: DatosAcuity, d: DatosAcuity, o: OpcionesComparar = O) => compararExports(a, d, C, TIPOS, o).diferencias;
const tipos = (xs: Diferencia[]) => xs.map((x) => x.tipo);
const textos = (xs: Diferencia[]) => xs.map((x) => x.queHacer);
const ILIMITADO = paquete({ producto: 'Ilimitado mensual', restantes: 'ilimitado' });
const NADA = 'Nada que hacer';

/*
 * LÜMA como lo deja la importación y lo que hace el panel, contado aparte de `comparar.ts`: los paquetes de
 * `planearPaquetes` con las reservas de su dueña (R21 = false: cada reserva sale del paquete de su código). Los ids van
 * al revés del orden de los códigos, para que un empate en `pickPackage` no salga igual que en `comparar.ts` por suerte.
 */
type PaqueteL = PackageView & { codigo: string; correo: string; nombre: string };
type ReservaL = { correo: string; fecha: string; hora: string; paqueteId: string };
type Luma = { paquetes: PaqueteL[]; deCodigo: Map<string, string>; reservas: ReservaL[]; soltados: Set<string> };

function importado(d: DatosAcuity, o: OpcionesComparar = O): Luma {
  const limpios = aplicarCorreosDecididos(d);
  const { paquetes } = planearPaquetes(limpios, new Map(), TIPOS, C, { descuentaAlReservar: o.descuentaAlReservar ?? true });
  const codigos = paquetes.map((p) => p.codigo).sort().reverse();
  const l: Luma = { paquetes: [], deCodigo: new Map(), reservas: [], soltados: new Set() };
  for (const p of paquetes) {
    const id = `L${codigos.indexOf(p.codigo)}`;
    const suyas = limpios.reservas.filter(
      (r) => !r.cancelada && r.fecha >= C && r.tipo === 'Reformer grupal' && (r.codigo || `suelta:${r.idAcuity}`) === p.codigo && r.correo === p.correo,
    );
    for (const r of suyas) l.reservas.push({ correo: p.correo, fecha: r.fecha, hora: r.hora, paqueteId: id });
    l.paquetes.push({
      id, codigo: p.codigo, correo: p.correo, nombre: p.nombre, classes: p.clases, balance: p.clases === null ? 0 : p.clases - suyas.length,
      startsOn: p.startsOn, expiresOn: p.expiresOn, pauses: [], followsId: null, validityDays: p.validityDays, grantedAt: 0,
    });
    l.deCodigo.set(p.codigo, id);
  }
  return l;
}

const delCodigo = (l: Luma, codigo: string) => {
  const p = l.paquetes.find((x) => x.id === l.deCodigo.get(codigo));
  if (!p) throw new Error(`no hay paquete ${codigo}`);
  return p;
};

/**
 * Una acción del panel, con sus reglas: cancelar a tiempo (más de `cancelarHoras` antes), reservar con `pickPackage` y que
 * salga el paquete del código de Acuity, fuera del día y de las horas, y sin una cancelación de esa clase antes en la lista
 * (el lugar se ofrece a la lista de espera), y «Ajustar» (`ajustarPaquete`) solo en paquetes de clases.
 * Como recepción: antes de cada paso mira lo que el panel dice (`debeDecir`: al reservar, el nombre del paquete con que
 * reservaría y cuántas le quedan, como lo enseña el buscador, o solo «Ilimitado»; al ajustar, las clases y el vencimiento
 * del único paquete que abre «Ajustar» en la ficha, `abreAjustar`, y ajusta ese, no el del código). Si no lo dice,
 * o el panel no deja hacerlo (ya no está reservada, no tiene con qué), no lo hace y devuelve false.
 */
function hacer(l: Luma, a: Accion, despues: DatosAcuity, o: OpcionesComparar): boolean {
  const suyos = l.paquetes.filter((p) => p.correo === a.correo);
  const falta = (fecha: string, hora: string) => studioInstant(fecha, hora).getTime() - o.ahora.getTime();
  switch (a.hacer) {
    case 'cancelar': {
      const i = l.reservas.findIndex((r) => r.correo === a.correo && r.fecha === a.fecha && r.hora === a.hora);
      if (i < 0) return false;
      expect(falta(a.fecha, a.hora) > o.cancelarHoras * HORA, 'cancelar tarde no le devuelve la clase').toBe(true);
      const p = l.paquetes.find((x) => x.id === l.reservas[i].paqueteId)!;
      if (p.classes !== null) p.balance += 1;
      l.reservas.splice(i, 1);
      l.soltados.add(`${a.fecha} ${a.hora}`);
      break;
    }
    case 'reservar': {
      expect(l.reservas.some((r) => r.correo === a.correo && r.fecha === a.fecha && r.hora === a.hora)).toBe(false);
      expect(a.fecha > studioDate(o.ahora) && falta(a.fecha, a.hora) > o.cancelarHoras * HORA, 'clase del día o dentro de las horas').toBe(true);
      expect(l.soltados.has(`${a.fecha} ${a.hora}`), 'el lugar que se soltó se ofrece a la lista de espera').toBe(false);
      const usadas: Record<string, number> = {};
      for (const r of l.reservas) if (r.correo === a.correo && r.fecha === a.fecha) usadas[r.paqueteId] = (usadas[r.paqueteId] ?? 0) + 1;
      const p = pickPackage(suyos, a.fecha, usadas, { ilimitadoPorDia: o.ilimitadoPorDia }) as PaqueteL | null;
      if (!p) return false;
      const dice = p.classes === null ? { paquete: 'Ilimitado', quedan: null } : { paquete: p.nombre, quedan: p.balance };
      if (dice.paquete !== a.debeDecir.paquete || dice.quedan !== a.debeDecir.quedan) return false;
      const enAcuity = aplicarCorreosDecididos(despues).reservas.find((r) => !r.cancelada && r.correo === a.correo && r.fecha === a.fecha && r.hora === a.hora)!;
      expect(a.codigo, 'el paso es con el paquete que usó en Acuity').toBe(enAcuity.codigo || `suelta:${enAcuity.idAcuity}`);
      expect(p.codigo, 'el panel la toma del paquete del paso').toBe(a.codigo);
      if (p.classes !== null) p.balance -= 1;
      l.reservas.push({ correo: a.correo, fecha: a.fecha, hora: a.hora, paqueteId: p.id });
      break;
    }
    case 'ajustar': {
      const p = abreAjustar(l, a.correo, studioDate(o.ahora));
      if (!p || (p.classes === null ? null : p.balance) !== a.debeDecir.quedan || p.expiresOn !== a.debeDecir.vence) return false;
      expect(p.classes, 'la lista solo ajusta paquetes de clases').not.toBeNull();
      expect(p.expiresOn >= studioDate(o.ahora), 'un vencido pide clases y días').toBe(true);
      if (a.quedan !== undefined) {
        expect(Number.isInteger(a.quedan) && a.quedan >= 0 && a.quedan <= 200, 'el panel deja de 0 a 200').toBe(true);
        p.balance = a.quedan;
      }
      if (a.vence !== undefined) {
        expect(a.vence >= p.startsOn, 'no puede vencer antes de empezar').toBe(true);
        expect(l.reservas.some((r) => r.paqueteId === p.id && r.fecha > a.vence!), 'tiene una clase después').toBe(false);
        p.expiresOn = a.vence;
      }
      break;
    }
  }
  return true;
}

/**
 * El único paquete que abre «Ajustar» en la ficha (`accionesDeFicha`): el que usa (`fichaAlumna`: empezado, vigente, con algo
 * que tomar, el que vence primero; si no, el último que empezó) o, si no, el primero por empezar. En un empate toma uno
 * cualquiera (aquí, por id, que va al revés de los códigos).
 */
function abreAjustar(l: Luma, correo: string, hoy: string): PaqueteL | null {
  const suyos = l.paquetes.filter((p) => p.correo === correo).sort((a, b) => a.id.localeCompare(b.id));
  const empezados = suyos.filter((p) => p.startsOn <= hoy);
  return (
    empezados.filter((p) => p.expiresOn >= hoy && (p.classes === null || p.balance > 0)).sort((a, b) => a.expiresOn.localeCompare(b.expiresOn))[0] ??
    [...empezados].sort((a, b) => (b.grantedAt ?? 0) - (a.grantedAt ?? 0))[0] ??
    suyos.filter((p) => p.startsOn > hoy).sort((a, b) => a.startsOn.localeCompare(b.startsOn))[0] ??
    null
  );
}

/** Sigue la lista en el panel: si un paso no se puede (`hacer` da false), ni ese ni los siguientes de esa alumna. Las que se pararon. */
function seguir(l: Luma, lista: Diferencia[], despues: DatosAcuity, o: OpcionesComparar): string[] {
  const paradas = new Set<string>();
  for (const d of lista) {
    for (const a of d.acciones) {
      if (paradas.has(a.correo)) continue;
      if (!hacer(l, a, despues, o)) paradas.add(a.correo);
    }
  }
  return [...paradas].sort();
}

/**
 * Lo que se compara al final: todos los paquetes vigentes de cada alumna (código, cuántas le quedan y vencimiento; uno de
 * clases en 0 y sin reservas es como no tenerlo) y todas las reservas, sin lo que la lista manda revisar a mano.
 */
function estado(l: Luma, fuera: { codigos: Set<string>; lugares: Set<string> }) {
  const paquetes: Record<string, string[]> = {};
  for (const p of l.paquetes) {
    const conReservas = l.reservas.some((r) => r.paqueteId === p.id);
    if (fuera.codigos.has(p.codigo) || p.expiresOn < C || (p.classes !== null && p.balance === 0 && !conReservas)) continue;
    (paquetes[p.correo] ??= []).push(`${p.codigo} ${p.classes === null ? 'ilimitado' : p.balance} ${p.expiresOn}`);
  }
  for (const xs of Object.values(paquetes)) xs.sort();
  const reservas = l.reservas.map((r) => `${r.correo} ${r.fecha} ${r.hora}`).filter((r) => !fuera.lugares.has(r)).sort();
  return { paquetes, reservas };
}

/** Las diferencias que se atienden a mano (sin acciones): no las que solo avisan («Nada que hacer»). */
const aMano = (lista: Diferencia[]) => lista.filter((d) => d.acciones.length === 0 && !d.queHacer.startsWith(NADA));

/**
 * Compara y hace solo las acciones automáticas, en orden, como recepción en el panel: cada paso se puede hacer y, al final,
 * todo lo que no está marcado a mano (sus paquetes y sus reservas, antes y después) queda como lo traería el export de
 * después, también el vencimiento. Con LÜMA como lo dejó la importación, el panel dice lo que pide cada paso. De lo de a
 * mano se quita solo lo suyo: el paquete si la diferencia es del paquete (sin `idAcuity`), y si es de una cita, su lugar
 * (y su clase suelta, que es de esa cita); el resto del paquete se compara.
 */
function quitados(lista: Diferencia[], antes: DatosAcuity, despues: DatosAcuity) {
  const manuales = aMano(lista);
  const codigos = new Set(
    manuales.filter((d) => d.codigo !== null && (d.idAcuity === null || d.codigo.startsWith('suelta:'))).map((d) => d.codigo!),
  );
  const ids = new Set(manuales.map((d) => d.idAcuity).filter((x) => x !== null));
  const lugares = new Set(
    [aplicarCorreosDecididos(antes), aplicarCorreosDecididos(despues)].flatMap((x) => x.reservas.filter((r) => ids.has(r.idAcuity)).map((r) => `${r.correo} ${r.fecha} ${r.hora}`)),
  );
  return { codigos, lugares };
}

function ciclo(antes: DatosAcuity, despues: DatosAcuity, o: OpcionesComparar = O): Diferencia[] {
  const lista = comparar(antes, despues, o);
  const l = importado(antes, o);
  expect(seguir(l, lista, despues, o), 'con LÜMA como lo dejó la importación, el panel dice lo que pide cada paso').toEqual([]);
  const { codigos, lugares } = quitados(lista, antes, despues);
  const queda = estado(l, { codigos, lugares });
  const esperado = estado(importado(despues, o), { codigos, lugares });
  expect(queda.paquetes).toEqual(esperado.paquetes);
  expect(queda.reservas).toEqual(esperado.reservas);
  return lista;
}

describe('compararExports: lo automático deja LÜMA como Acuity; lo demás va a mano', () => {
  it('sin cambios da una lista vacía', () => {
    expect(ciclo(datos(), datos())).toEqual([]);
    expect(compararExports(datos(), datos(), C, TIPOS, O).avisos).toEqual([]);
  });

  it('(a) reserva nueva: Acuity bajó R y LÜMA la reserva', () => {
    const lista = ciclo(datos({ reservas: [] }), datos({ paquetes: [paquete({ restantes: 4 })] }));
    expect(lista).toEqual([
      {
        tipo: 'reserva_nueva', correo: 'ana@ejemplo.mx', codigo: 'P-1', idAcuity: 'A-1', antes: 'no estaba',
        despues: '4 de enero a las 8:00 AM',
        queHacer: 'Reservarle en el panel la clase del 4 de enero a las 8:00 AM. Antes, el panel debe decir «8 clases» y que le quedan 5 clases',
        acciones: [
          { hacer: 'reservar', correo: 'ana@ejemplo.mx', fecha: '2027-01-04', hora: '08:00', codigo: 'P-1', debeDecir: { paquete: '8 clases', quedan: 5 } },
        ],
      },
    ]);
  });

  it('(b) cancelación a tiempo: Acuity devolvió la clase', () => {
    const lista = ciclo(datos(), datos({ paquetes: [paquete({ restantes: 6 })], reservas: [reserva({ cancelada: true })] }));
    expect(textos(lista)).toEqual(['Cancelarle en el panel la clase del 4 de enero a las 8:00 AM, sin cobrarle']);
    expect(lista[0].acciones).toEqual([{ hacer: 'cancelar', correo: 'ana@ejemplo.mx', fecha: '2027-01-04', hora: '08:00' }]);
  });

  it('(c) cancelación tarde con R = 0: primero cancelar, luego que le queden 0 (el número, después de cancelar)', () => {
    const antes = datos({ paquetes: [paquete({ restantes: 0 })] });
    const despues = datos({ paquetes: [paquete({ restantes: 0 })], reservas: [reserva({ cancelada: true })] });
    const lista = ciclo(antes, despues);
    expect(tipos(lista)).toEqual(['reserva_cancelada', 'restantes']);
    expect(lista[1].queHacer).toBe(
      'Ajustar en el panel su paquete «8 clases» (vence el 31 de enero): que le queden 0 clases (en Acuity le siguen quedando 0). ' +
        'Antes, el panel debe decir que le queda 1 clase y que vence el 31 de enero',
    );
    expect(lista[1].acciones).toEqual([{ hacer: 'ajustar', correo: 'ana@ejemplo.mx', codigo: 'P-1', quedan: 0, debeDecir: { quedan: 1, vence: '2027-01-31' } }]);
  });

  it('(d) una cita movida va a mano: en el panel es cancelar y reservar', () => {
    const lista = ciclo(datos(), datos({ reservas: [reserva({ fecha: '2027-01-06', hora: '18:00' })] }));
    expect(lista).toEqual([
      {
        tipo: 'reserva_movida', correo: 'ana@ejemplo.mx', codigo: 'P-1', idAcuity: 'A-1',
        antes: '4 de enero a las 8:00 AM', despues: '6 de enero a las 6:00 PM',
        queHacer: 'Revisar a mano: en Acuity movió su clase del 4 de enero a las 8:00 AM al 6 de enero a las 6:00 PM; en LÜMA sigue reservada el 4 de enero a las 8:00 AM. ' +
          'En el panel es cancelar una y reservar la otra: revisar que no pierda ni gane una clase',
        acciones: [],
      },
    ]);
  });

  it('(e) paquete nuevo: pide una cortesía y va a mano, con la reserva que lo usa', () => {
    const despues = datos({
      paquetes: [paquete(), paquete({ codigo: 'P-2', restantes: 3, venceEl: '2027-01-20' })],
      reservas: [reserva(), reserva({ idAcuity: 'A-2', codigo: 'P-2', fecha: '2027-01-05' })],
    });
    const lista = ciclo(datos(), despues);
    expect(lista.map((d) => [d.tipo, d.codigo, d.queHacer, d.acciones])).toEqual([
      [
        'paquete_nuevo', 'P-2',
        'Revisar a mano: en Acuity tiene un paquete nuevo «8 clases» (le quedan 3 clases y tiene 1 reserva, vence el 20 de enero); en LÜMA no lo tiene. ' +
          'Dárselo pide una cortesía (no se revisó si el tipo «8 clases» se sigue vendiendo)',
        [],
      ],
      [
        'reserva_nueva', 'P-2',
        'Revisar a mano: en Acuity reservó la clase del 5 de enero a las 8:00 AM; en LÜMA no la tiene. La reservó con su paquete «8 clases» (vence el 20 de enero), que se revisa a mano en esta lista',
        [],
      ],
    ]);
  });

  it('paquete nuevo Ilimitado: también a mano', () => {
    const despues = datos({ paquetes: [paquete(), { ...ILIMITADO, codigo: 'P-3', correo: 'bea@ejemplo.mx', venceEl: '2027-02-10' }] });
    const lista = ciclo(datos(), despues);
    expect(lista.map((d) => [d.tipo, d.correo, d.queHacer, d.acciones])).toEqual([
      [
        'paquete_nuevo', 'bea@ejemplo.mx',
        'Revisar a mano: en Acuity tiene un paquete nuevo «Ilimitado» (sin límite de clases, vence el 10 de febrero); en LÜMA no lo tiene. ' +
          'Dárselo pide una cortesía (no se revisó si el tipo «Ilimitado» se sigue vendiendo)',
        [],
      ],
    ]);
  });

  it('(f) Acuity cambió R sin reservas: que le queden las de ahora', () => {
    const lista = ciclo(datos(), datos({ paquetes: [paquete({ restantes: 4 })] }));
    expect(textos(lista)).toEqual([
      'Ajustar en el panel su paquete «8 clases» (vence el 31 de enero): que le queden 4 clases (en Acuity le quedaban 5 y ahora 4). ' +
        'Antes, el panel debe decir que le quedan 5 clases y que vence el 31 de enero',
    ]);
  });

  it('(g) la cita pasa a otra con el código de ana: se cancela a ana y se revisa con la otra', () => {
    const despues = datos({ reservas: [reserva({ correo: 'bea@ejemplo.mx' })] });
    const r = compararExports(datos(), despues, C, TIPOS, O);
    expect(r.diferencias.map((d) => [d.tipo, d.correo])).toEqual([
      ['reserva_cancelada', 'ana@ejemplo.mx'],
      ['reserva_revisar', 'bea@ejemplo.mx'],
    ]);
    expect(r.diferencias[1].queHacer).toBe('Revisar con ella la clase del 4 de enero a las 8:00 AM: reservó con el paquete de ana@ejemplo.mx');
    expect(r.diferencias[1].acciones).toEqual([]);
    // Mismo nombre y celular que ana (datos de omisión): también sale el par para decidir.
    expect(r.pendientes.map((p) => [p.tipo, p.clave])).toEqual([['codigo', 'P-1'], ['par', 'ana@ejemplo.mx|bea@ejemplo.mx']]);
    ciclo(datos(), despues);
  });

  it('(h) cambio de vencimiento de un paquete de clases, antes de reservar', () => {
    const lista = ciclo(datos(), datos({ paquetes: [paquete({ venceEl: '2027-02-15' })] }));
    expect(lista.map((d) => [d.tipo, d.queHacer])).toEqual([
      ['vencimiento', 'Cambiarle el vencimiento a su paquete «8 clases»: del 31 de enero al 15 de febrero. Antes, el panel debe decir que le quedan 5 clases y que vence el 31 de enero'],
    ]);
    expect(lista[0].acciones).toEqual([{ hacer: 'ajustar', correo: 'ana@ejemplo.mx', codigo: 'P-1', vence: '2027-02-15', debeDecir: { quedan: 5, vence: '2027-01-31' } }]);
    const mismoMes = comparar(datos({ paquetes: [paquete({ venceEl: '2027-01-20' })], reservas: [] }), datos({ reservas: [] }));
    expect(mismoMes[0].queHacer).toBe('Cambiarle el vencimiento a su paquete «8 clases»: del 20 al 31 de enero. Antes, el panel debe decir que le quedan 5 clases y que vence el 20 de enero');
    // La reserva nueva cae después del vencimiento de antes: se alarga primero.
    const despues = datos({ paquetes: [paquete({ restantes: 4, venceEl: '2027-02-15' })], reservas: [reserva(), reserva({ idAcuity: 'A-2', fecha: '2027-02-10' })] });
    expect(tipos(ciclo(datos(), despues))).toEqual(['vencimiento', 'reserva_nueva']);
  });

  it('si Acuity acorta el vencimiento antes de una clase, la importación lo deja en esa clase y el panel lo puede ajustar', () => {
    const antes = datos({ reservas: [reserva({ fecha: '2027-01-25' })] });
    const despues = datos({ paquetes: [paquete({ venceEl: '2027-01-20' })], reservas: [reserva({ fecha: '2027-01-25' })] });
    const lista = ciclo(antes, despues);
    expect(lista.map((d) => [d.tipo, d.queHacer, d.acciones.length])).toEqual([
      ['vencimiento', 'Cambiarle el vencimiento a su paquete «8 clases»: del 31 al 25 de enero. Antes, el panel debe decir que le quedan 5 clases y que vence el 31 de enero', 1],
    ]);
  });

  it('un paquete que en LÜMA ya venció cuando se sigue la lista no se ajusta solo: el panel pide clases y días', () => {
    const lista = ciclo(datos({ reservas: [] }), datos({ paquetes: [paquete({ restantes: 4 })], reservas: [] }), { ...O, ahora: studioInstant('2027-02-05', '08:00') });
    expect(lista.map((d) => [d.tipo, d.antes, d.despues, d.queHacer, d.acciones])).toEqual([
      [
        'restantes', '5', '4',
        'Revisar a mano: en Acuity le quedan 4 clases en su paquete «8 clases», que vence el 31 de enero; en LÜMA hoy: «8 clases» (le quedan 5 clases, vence el 31 de enero). ' +
          'En LÜMA ya venció: el panel pide darle clases y días',
        [],
      ],
    ]);
  });

  it('una cita nueva se decide como en la importación; la suelta nueva pide una cortesía y va a mano', () => {
    const despues = datos({
      clientas: [],
      paquetes: [paquete(), paquete({ codigo: 'P-9', producto: 'Promo', correo: 'eva@ejemplo.mx' })],
      reservas: [
        reserva(),
        reserva({ idAcuity: 'B-1', correo: 'bea@ejemplo.mx', codigo: '', pagada: true, fecha: '2027-01-05' }),
        reserva({ idAcuity: 'C-1', correo: 'cami@ejemplo.mx', codigo: '', fecha: '2027-01-05' }),
        reserva({ idAcuity: 'D-1', correo: 'dani@ejemplo.mx', codigo: '', pagada: true, fecha: '2027-01-05' }),
        reserva({ idAcuity: 'E-1', correo: 'eva@ejemplo.mx', codigo: 'P-9', fecha: '2027-01-05' }),
      ],
      decisiones: [
        { caso: 'tipo_grupo', tipo: 'Reformer grupal' },
        { caso: 'cuenta_existente', correo: 'dani@ejemplo.mx', decision: 'no_traer' },
      ],
    });
    const lista = ciclo(datos({ clientas: [] }), despues);
    expect(lista.map((d) => [d.correo, d.tipo, d.queHacer, d.acciones])).toEqual([
      [
        'bea@ejemplo.mx', 'reserva_nueva',
        'Revisar a mano: en Acuity reservó la clase del 5 de enero a las 8:00 AM; en LÜMA no la tiene. La pagó suelta: dársela pide una clase suelta de cortesía',
        [],
      ],
      ['cami@ejemplo.mx', 'reserva_revisar', 'Revisar con ella la clase del 5 de enero a las 8:00 AM: no tiene con qué pagarla (venderle y reservarle en el panel)', []],
      ['dani@ejemplo.mx', 'reserva_revisar', 'Atender a mano la clase del 5 de enero a las 8:00 AM: su cuenta no se trajo', []],
      ['eva@ejemplo.mx', 'reserva_revisar', 'Revisar con ella la clase del 5 de enero a las 8:00 AM: su reserva usa un paquete que no se trajo (Promoción vieja)', []],
    ]);
  });

  it('la suelta nueva de quien ya tiene paquete: a mano, sin tocar su paquete', () => {
    const despues = datos({ reservas: [reserva(), reserva({ idAcuity: 'S-1', codigo: '', pagada: true, fecha: '2027-01-05' })] });
    const lista = ciclo(datos(), despues);
    expect(lista.map((d) => [d.tipo, d.codigo, d.acciones])).toEqual([['reserva_nueva', 'suelta:S-1', []]]);
  });

  it('la suelta movida del 4 de enero al 10 de febrero va a mano y ya no regala una clase', () => {
    const suelta = reserva({ idAcuity: 'S-1', codigo: '', pagada: true });
    const antes = datos({ reservas: [suelta] });
    const despues = datos({ reservas: [{ ...suelta, fecha: '2027-02-10' }] });
    const lista = ciclo(antes, despues);
    expect(lista).toEqual([
      {
        tipo: 'reserva_movida', correo: 'ana@ejemplo.mx', codigo: 'suelta:S-1', idAcuity: 'S-1',
        antes: '4 de enero a las 8:00 AM', despues: '10 de febrero a las 8:00 AM',
        queHacer: 'Revisar a mano: en Acuity movió su clase del 4 de enero a las 8:00 AM al 10 de febrero a las 8:00 AM; en LÜMA sigue reservada el 4 de enero a las 8:00 AM, ' +
          'con su clase suelta, que vence el 29 de enero. En el panel es cancelar una y reservar la otra: revisar que no pierda ni gane una clase',
        acciones: [],
      },
    ]);
    // Nada se le da ni se le reserva: su paquete «8 clases» queda con sus 5 (ciclo lo compara).
    expect(lista.flatMap((d) => d.acciones)).toEqual([]);
  });

  it('C: la suelta cancelada va a mano', () => {
    const suelta = reserva({ idAcuity: 'S-1', codigo: '', pagada: true });
    const lista = ciclo(datos({ paquetes: [], reservas: [suelta] }), datos({ paquetes: [], reservas: [{ ...suelta, cancelada: true }] }));
    expect(lista.map((d) => [d.tipo, d.queHacer, d.acciones])).toEqual([
      [
        'reserva_cancelada',
        'Revisar a mano: en Acuity ya no tiene la clase del 4 de enero a las 8:00 AM; en LÜMA sigue reservada. ' +
          'Era una clase suelta: revisar con ella si se le devolvió el pago o si la clase se le queda para otro día',
        [],
      ],
    ]);
  });

  it('lista de espera: cancelar y reservar la misma clase va a mano (las dos), y otra clase sigue automática', () => {
    const deBea = paquete({ codigo: 'P-2', correo: 'bea@ejemplo.mx' });
    const antes = datos({ paquetes: [paquete(), deBea] });
    const despues = datos({
      paquetes: [paquete({ restantes: 6 }), { ...deBea, restantes: 3 }],
      reservas: [
        reserva({ cancelada: true }),
        reserva({ idAcuity: 'B-1', correo: 'bea@ejemplo.mx', codigo: 'P-2' }),
        reserva({ idAcuity: 'B-2', correo: 'bea@ejemplo.mx', codigo: 'P-2', fecha: '2027-01-06' }),
      ],
    });
    const lista = ciclo(antes, despues);
    expect(lista.map((d) => [d.tipo, d.correo, d.idAcuity, d.acciones.length])).toEqual([
      ['reserva_nueva', 'bea@ejemplo.mx', 'B-2', 1],
      ['reserva_cancelada', 'ana@ejemplo.mx', 'A-1', 0],
      ['restantes', 'ana@ejemplo.mx', null, 0],
      ['reserva_nueva', 'bea@ejemplo.mx', 'B-1', 0],
      ['restantes', 'bea@ejemplo.mx', null, 0],
    ]);
    expect(lista[1].queHacer).toBe(
      'Revisar a mano: en Acuity ya no tiene la clase del 4 de enero a las 8:00 AM; en LÜMA sigue reservada. ' +
        'En esa clase también entra otra reserva de esta lista: si se cancela primero, el panel ofrece el lugar a la lista de espera',
    );
    expect(lista[2].queHacer).toBe(
      'Revisar a mano, junto con sus clases de esta lista: en Acuity le quedan 6 clases en su paquete «8 clases», que vence el 31 de enero; ' +
        'en LÜMA hoy: «8 clases» (le quedan 5 clases, vence el 31 de enero)',
    );
    expect(lista[3].queHacer).toBe(
      'Revisar a mano: en Acuity reservó la clase del 4 de enero a las 8:00 AM; en LÜMA no la tiene. ' +
        'En esa clase también se cancela otra reserva de esta lista: al cancelarla, el panel ofrece el lugar a la lista de espera',
    );
  });

  it('la misma cita cambia de dueña tras sus datos: cancelar a una y reservar a la otra es la misma clase, a mano', () => {
    const antes = datos({ paquetes: [paquete(), paquete({ codigo: 'P-2', correo: 'bea@ejemplo.mx' })] });
    const despues = datos({
      paquetes: [paquete({ restantes: 6 }), paquete({ codigo: 'P-2', correo: 'bea@ejemplo.mx', restantes: 4 })],
      reservas: [reserva({ correo: 'bea@ejemplo.mx', codigo: 'P-2' })],
    });
    const lista = ciclo(antes, despues);
    expect(lista.map((d) => [d.tipo, d.correo, d.codigo, d.acciones])).toEqual([
      ['reserva_cancelada', 'ana@ejemplo.mx', 'P-1', []],
      ['restantes', 'ana@ejemplo.mx', 'P-1', []],
      ['reserva_nueva', 'bea@ejemplo.mx', 'P-2', []],
      ['restantes', 'bea@ejemplo.mx', 'P-2', []],
    ]);
  });

  it('B: el paquete cambia de dueña (caso=codigo): a mano, con la reserva que lo usa', () => {
    const despues = datos({
      paquetes: [paquete({ restantes: 4 })],
      reservas: [reserva({ idAcuity: 'A-5', correo: 'bea@ejemplo.mx' })],
      decisiones: [
        { caso: 'tipo_grupo', tipo: 'Reformer grupal' },
        { caso: 'codigo', clave: 'P-1', decision: 'de_quien_reserva', correo: null },
      ],
    });
    const lista = ciclo(datos({ reservas: [] }), despues);
    expect(lista.map((d) => [d.tipo, d.correo, d.antes, d.despues, d.queHacer, d.acciones])).toEqual([
      [
        'paquete_cambia_de_duena', 'bea@ejemplo.mx', 'ana@ejemplo.mx', 'bea@ejemplo.mx',
        'Revisar a mano: en Acuity su paquete «8 clases» pasó de ana@ejemplo.mx a bea@ejemplo.mx (le quedan 4 clases y tiene 1 reserva, vence el 31 de enero); ' +
          'en LÜMA sigue siendo de ana@ejemplo.mx: «8 clases» (le quedan 5 clases, vence el 31 de enero)',
        [],
      ],
      [
        'reserva_nueva', 'bea@ejemplo.mx', 'no estaba', '4 de enero a las 8:00 AM',
        'Revisar a mano: en Acuity reservó la clase del 4 de enero a las 8:00 AM; en LÜMA no la tiene. La reservó con su paquete «8 clases» (vence el 31 de enero), que se revisa a mano en esta lista',
        [],
      ],
    ]);
  });

  it('B: pasa a quien ya tiene su paquete: la reserva de la otra se cancela sola y lo demás va a mano', () => {
    const deBea = paquete({ codigo: 'P-2', correo: 'bea@ejemplo.mx', restantes: 2, venceEl: '2027-01-25' });
    const antes = datos({ paquetes: [paquete(), deBea] });
    const despues = datos({
      paquetes: [paquete({ restantes: 4 }), deBea],
      reservas: [reserva({ idAcuity: 'A-5', correo: 'bea@ejemplo.mx', fecha: '2027-01-06' })],
      decisiones: [
        { caso: 'tipo_grupo', tipo: 'Reformer grupal' },
        { caso: 'codigo', clave: 'P-1', decision: 'de_quien_reserva', correo: null },
      ],
    });
    const lista = ciclo(antes, despues);
    expect(lista.map((d) => [d.tipo, d.correo, d.acciones.length])).toEqual([
      ['reserva_cancelada', 'ana@ejemplo.mx', 1],
      ['paquete_cambia_de_duena', 'bea@ejemplo.mx', 0],
      ['reserva_nueva', 'bea@ejemplo.mx', 0],
    ]);
    // La cancelación automática ya le regresó la clase a ana en LÜMA.
    expect(lista[1].queHacer).toContain('en LÜMA sigue siendo de ana@ejemplo.mx: «8 clases» (le quedan 6 clases, vence el 31 de enero)');
  });

  it('B: de Ilimitado a clases y al revés: a mano, y su reserva se queda', () => {
    const lista = ciclo(datos({ paquetes: [ILIMITADO] }), datos({ paquetes: [paquete({ restantes: 3 })] }));
    expect(lista.map((d) => [d.tipo, d.antes, d.despues, d.queHacer, d.acciones])).toEqual([
      [
        'restantes', 'ilimitado', '3',
        'Revisar a mano: en Acuity su paquete ahora es «8 clases» (le quedan 3 clases y tiene 1 reserva, vence el 31 de enero); ' +
          'en LÜMA sigue siendo «Ilimitado» (sin límite de clases, vence el 31 de enero)',
        [],
      ],
    ]);
    const vuelta = ciclo(datos({ paquetes: [paquete({ restantes: 3 })] }), datos({ paquetes: [ILIMITADO] }));
    expect(textos(vuelta)).toEqual([
      'Revisar a mano: en Acuity su paquete ahora es «Ilimitado» (sin límite de clases y tiene 1 reserva, vence el 31 de enero); ' +
        'en LÜMA sigue siendo «8 clases» (le quedan 3 clases, vence el 31 de enero)',
    ]);
  });

  it('el Ilimitado que cambia de vencimiento: a mano (la lista solo ajusta paquetes de clases)', () => {
    const lista = ciclo(datos({ paquetes: [ILIMITADO] }), datos({ paquetes: [{ ...ILIMITADO, venceEl: '2027-02-15' }] }));
    expect(lista.map((d) => [d.tipo, d.queHacer, d.acciones])).toEqual([
      ['vencimiento', 'Revisar a mano: en Acuity su paquete «Ilimitado» ahora vence el 15 de febrero; en LÜMA vence el 31 de enero', []],
    ]);
  });

  it('A: el panel la tomaría de otro paquete (el que vence antes): a mano, y su paquete se revisa con ella', () => {
    const p1 = paquete({ restantes: 3, venceEl: '2027-01-20' });
    const p2 = paquete({ codigo: 'P-2', restantes: 5 });
    const antes = datos({ paquetes: [p1, p2], reservas: [] });
    // En Acuity reservó con P-2 y además le quitaron una a mano de P-2.
    const despues = datos({ paquetes: [p1, { ...p2, restantes: 3 }], reservas: [reserva({ codigo: 'P-2' })] });
    const lista = ciclo(antes, despues);
    expect(lista.map((d) => [d.tipo, d.codigo, d.queHacer, d.acciones])).toEqual([
      [
        'reserva_nueva', 'P-2',
        'Revisar a mano: en Acuity reservó la clase del 4 de enero a las 8:00 AM; en LÜMA no la tiene. ' +
          'El panel la tomaría de su paquete «8 clases» (vence el 20 de enero), y en Acuity la reservó con «8 clases» (vence el 31 de enero)',
        [],
      ],
      [
        'restantes', 'P-2',
        'Revisar a mano, junto con sus clases de esta lista: en Acuity le quedan 3 clases en su paquete «8 clases», que vence el 31 de enero; ' +
          'en LÜMA hoy: «8 clases» (le quedan 5 clases, vence el 31 de enero)',
        [],
      ],
    ]);
  });

  it('A: dos paquetes que el panel no distingue (vencen y empiezan el mismo día): no se sabe cuál toma, a mano', () => {
    const p1 = paquete({ restantes: 2 });
    const p2 = paquete({ codigo: 'P-2', restantes: 5 });
    const antes = datos({ paquetes: [p1, p2], reservas: [] });
    const despues = datos({ paquetes: [p1, { ...p2, restantes: 4 }], reservas: [reserva({ codigo: 'P-2' })] });
    const lista = ciclo(antes, despues);
    expect(tipos(lista)).toEqual(['reserva_nueva', 'restantes']);
    expect(lista[0].queHacer).toBe(
      'Revisar a mano: en Acuity reservó la clase del 4 de enero a las 8:00 AM; en LÜMA no la tiene. El panel la tomaría de uno de sus paquetes que vencen el 31 de enero (no se sabe cuál)',
    );
    expect(lista.flatMap((d) => d.acciones)).toEqual([]);
  });

  it('A: sin clases con qué reservarla en el panel: a mano', () => {
    const antes = datos({ paquetes: [paquete({ restantes: 0 })] });
    const despues = datos({ paquetes: [paquete({ restantes: 0 })], reservas: [reserva(), reserva({ idAcuity: 'A-2', fecha: '2027-01-06' })] });
    const lista = ciclo(antes, despues);
    expect(lista.map((d) => [d.tipo, d.queHacer, d.acciones])).toEqual([
      [
        'reserva_nueva',
        'Revisar a mano: en Acuity reservó la clase del 6 de enero a las 8:00 AM; en LÜMA no la tiene. El panel no tiene con qué reservarla: a su paquete «8 clases» (vence el 31 de enero) no le quedan clases',
        [],
      ],
    ]);
  });

  it('el Ilimitado ya usado ese día: el panel no deja reservar otra, a mano; con un tope de 2 por día, sí', () => {
    const despues = datos({ paquetes: [ILIMITADO], reservas: [reserva(), reserva({ idAcuity: 'A-2', hora: '09:00' })] });
    const lista = ciclo(datos({ paquetes: [ILIMITADO] }), despues);
    expect(lista.map((d) => [d.tipo, d.queHacer, d.acciones])).toEqual([
      [
        'reserva_nueva',
        'Revisar a mano: en Acuity reservó la clase del 4 de enero a las 9:00 AM; en LÜMA no la tiene. Ya tiene su clase de ese día con su Ilimitado: el panel no deja reservarle otra',
        [],
      ],
    ]);
    const conDos = ciclo(datos({ paquetes: [ILIMITADO] }), despues, { ...O, ilimitadoPorDia: 2 });
    expect(conDos.map((d) => [d.tipo, d.acciones.length])).toEqual([['reserva_nueva', 1]]);
  });

  it('cancelar dentro de cancelarHoras o con la clase empezada va a mano; con más margen, automático', () => {
    const antes = datos();
    const despues = datos({ paquetes: [paquete({ restantes: 6 })], reservas: [reserva({ cancelada: true })] });
    const tres = { ...O, ahora: studioInstant('2027-01-04', '05:00') };
    const lista = ciclo(antes, despues, tres);
    expect(lista.map((d) => [d.tipo, d.queHacer, d.acciones])).toEqual([
      [
        'reserva_cancelada',
        'Revisar a mano: en Acuity ya no tiene la clase del 4 de enero a las 8:00 AM; en LÜMA sigue reservada. Faltan menos de 6 horas: el panel la cancelaría tarde, sin devolverle la clase',
        [],
      ],
      [
        'restantes',
        'Revisar a mano, junto con sus clases de esta lista: en Acuity le quedan 6 clases en su paquete «8 clases», que vence el 31 de enero; en LÜMA hoy: «8 clases» (le quedan 5 clases, vence el 31 de enero)',
        [],
      ],
    ]);
    const empezada = comparar(antes, despues, { ...O, ahora: studioInstant('2027-01-04', '08:30') });
    expect(empezada[0].queHacer).toContain('La clase ya empezó: el panel ya no la cancela');
    // Las horas son las del estudio: con 2, a las 5:00 todavía es a tiempo.
    expect(ciclo(antes, despues, { ...tres, cancelarHoras: 2 }).map((d) => [d.tipo, d.acciones.length])).toEqual([['reserva_cancelada', 1]]);
  });

  it('reservar una clase del día o dentro de cancelarHoras va a mano', () => {
    const antes = datos({ reservas: [] });
    const despues = datos({ paquetes: [paquete({ restantes: 4 })] });
    const hoy = comparar(antes, despues, { ...O, cancelarHoras: 0, ahora: studioInstant('2027-01-04', '06:00') });
    expect(hoy.map((d) => [d.tipo, d.acciones.length])).toEqual([['reserva_nueva', 0], ['restantes', 0]]);
    expect(hoy[0].queHacer).toBe('Revisar a mano: en Acuity reservó la clase del 4 de enero a las 8:00 AM; en LÜMA no la tiene. La clase es hoy');
    const horas = ciclo(antes, despues, { ...O, cancelarHoras: 24, ahora: studioInstant('2027-01-03', '20:00') });
    expect(horas[0].queHacer).toBe('Revisar a mano: en Acuity reservó la clase del 4 de enero a las 8:00 AM; en LÜMA no la tiene. Faltan menos de 24 horas para la clase');
    const paso = comparar(antes, despues, { ...O, ahora: studioInstant('2027-01-05', '08:00') });
    expect(paso[0].queHacer).toContain('La clase ya pasó');
  });

  it('arriba de la lista, el aviso del permiso de «Ajustar» y del correo a la alumna, con la hora para seguirla', () => {
    const reservar = compararExports(datos({ reservas: [] }), datos({ paquetes: [paquete({ restantes: 4 })] }), C, TIPOS, O);
    expect(reservar.avisos).toEqual([
      'Antes de seguir la lista en el panel: cancelar o reservar le manda un correo a la alumna. ' +
        'Cada paso dice lo que el panel debe decir antes de hacerlo: si no lo dice, o si el panel rechaza un paso (clase llena, ya no está reservada…), ese paso y los que siguen de esa alumna van a mano. ' +
        'Vale para seguirla desde el 30 de diciembre a las 8:00 AM: más tarde, una clase puede quedar a menos de 6 horas y hay que volver a comparar',
    ]);
    const ambos = compararExports(datos(), datos({ paquetes: [paquete({ restantes: 0 })], reservas: [reserva({ cancelada: true })] }), C, TIPOS, O);
    expect(ambos.avisos[0]).toBe(
      'Antes de seguir la lista en el panel: «Ajustar» pide el permiso «Ajustar clases y vigencia» (Gerencia), y cancelar o reservar le manda un correo a la alumna. ' +
        'Cada paso dice lo que el panel debe decir antes de hacerlo: si no lo dice, o si el panel rechaza un paso (clase llena, ya no está reservada…), ese paso y los que siguen de esa alumna van a mano. ' +
        'Vale para seguirla desde el 30 de diciembre a las 8:00 AM: más tarde, una clase puede quedar a menos de 6 horas y hay que volver a comparar',
    );
    // Solo cosas a mano: no hay nada que seguir en el panel.
    expect(compararExports(datos(), datos({ reservas: [reserva({ fecha: '2027-01-06' })] }), C, TIPOS, O).avisos).toEqual([]);
  });

  it('D: avisa si el export de después no trae todas las decisiones del de antes', () => {
    const conPar = [{ caso: 'tipo_grupo', tipo: 'Reformer grupal' }, { caso: 'cuenta_existente', correo: 'eva@ejemplo.mx', decision: 'no_traer' }] as DatosAcuity['decisiones'];
    const r = compararExports(datos({ decisiones: conPar }), datos(), C, TIPOS, O);
    expect(r.avisos).toEqual([
      'decisiones.csv del export de después no trae 1 decisión del de antes (cuenta_existente eva@ejemplo.mx): se comparó con las de después',
    ]);
    expect(compararExports(datos(), datos({ decisiones: conPar }), C, TIPOS, O).avisos).toEqual([]);
  });

  it('el tipo de la cita cambió a la misma hora: en LÜMA es la misma clase y no hay nada que hacer', () => {
    const decisiones: DatosAcuity['decisiones'] = [{ caso: 'tipo_grupo', tipo: 'Reformer grupal' }, { caso: 'tipo_grupo', tipo: 'Reformer intermedio' }];
    const despues = datos({ reservas: [reserva({ tipo: 'Reformer intermedio' })], decisiones });
    const lista = comparar(datos({ decisiones }), despues);
    expect(lista.map((d) => [d.tipo, d.antes, d.despues, d.queHacer, d.acciones])).toEqual([
      [
        'reserva_movida', 'Reformer grupal', 'Reformer intermedio',
        'Nada que hacer en el panel: en Acuity la clase del 4 de enero a las 8:00 AM pasó de «Reformer grupal» a «Reformer intermedio», y en LÜMA es la misma clase',
        [],
      ],
    ]);
  });

  it('una cita que ya estaba fuera: igual no se repite; si se mueve, se revisa otra vez con la hora de antes', () => {
    const fuera = reserva({ idAcuity: 'B-1', correo: 'bea@ejemplo.mx' }); // con el paquete de ana: codigo_ajeno
    const antes = datos({ reservas: [reserva(), fuera] });
    expect(ciclo(antes, datos({ reservas: [reserva(), fuera] }))).toEqual([]);
    const lista = ciclo(antes, datos({ reservas: [reserva(), { ...fuera, fecha: '2027-01-07' }] }));
    expect(lista.map((d) => [d.tipo, d.antes, d.despues, d.queHacer])).toEqual([
      ['reserva_revisar', '4 de enero a las 8:00 AM', '7 de enero a las 8:00 AM', 'Revisar con ella la clase del 7 de enero a las 8:00 AM: reservó con el paquete de ana@ejemplo.mx'],
    ]);
  });

  it('una cita que desaparece del export se cancela', () => {
    const lista = ciclo(datos(), datos({ paquetes: [paquete({ restantes: 6 })], reservas: [] }));
    expect(lista.map((d) => [d.tipo, d.queHacer])).toEqual([['reserva_cancelada', 'Cancelarle en el panel la clase del 4 de enero a las 8:00 AM, sin cobrarle']]);
  });

  it('paquete_quitado: el código ya no sale; su reserva se cancela y lo demás va a mano', () => {
    const lista = ciclo(datos(), datos({ paquetes: [] }));
    expect(lista.map((d) => [d.tipo, d.queHacer, d.acciones.length])).toEqual([
      ['reserva_cancelada', 'Cancelarle en el panel la clase del 4 de enero a las 8:00 AM, sin cobrarle', 1],
      ['paquete_quitado', 'Revisar a mano: en Acuity su paquete «8 clases» ya no sale; en LÜMA tiene «8 clases» (le quedan 6 clases, vence el 31 de enero)', 0],
      ['reserva_revisar', 'Revisar con ella la clase del 4 de enero a las 8:00 AM: su reserva usa un paquete que no se trajo (no sale en el export)', 0],
    ]);
  });

  it('paquete_quitado: el paquete sigue en Acuity pero ya no se trae, con su motivo', () => {
    // Las dos se comparan con las decisiones del de después: lo que cambia es el paquete (ahora es de un producto que no se trae).
    const lista = comparar(datos(), datos({ paquetes: [paquete({ producto: 'Promo' })] }));
    expect(lista.map((d) => [d.tipo, d.despues, d.queHacer])).toEqual([
      ['reserva_cancelada', 'cancelada', 'Cancelarle en el panel la clase del 4 de enero a las 8:00 AM, sin cobrarle'],
      ['paquete_quitado', 'ya no se trae', 'Revisar a mano: en Acuity su paquete «8 clases» ya no se trae (Promoción vieja); en LÜMA tiene «8 clases» (le quedan 6 clases, vence el 31 de enero)'],
      ['reserva_revisar', '4 de enero a las 8:00 AM', 'Revisar con ella la clase del 4 de enero a las 8:00 AM: su reserva usa un paquete que no se trajo (Promoción vieja)'],
    ]);
  });

  it('los textos de revisar: sin correo en Acuity, y un paquete que falta decidir', () => {
    const despues = datos({
      paquetes: [paquete(), paquete({ codigo: 'P-9', correo: '' })],
      reservas: [
        reserva(),
        reserva({ idAcuity: 'X-1', correo: '', codigo: '', pagada: true, fecha: '2027-01-05' }),
        reserva({ idAcuity: 'Y-1', correo: 'ana@ejemplo.mx', codigo: 'P-9', fecha: '2027-01-06' }),
      ],
    });
    const lista = comparar(datos(), despues);
    expect(lista.map((d) => [d.correo, d.queHacer])).toEqual([
      ['', 'Revisar la clase del 5 de enero a las 8:00 AM: no tiene correo en Acuity'],
      ['ana@ejemplo.mx', 'Revisar con ella la clase del 6 de enero a las 8:00 AM: su reserva usa un paquete que no se trajo (falta decidirlo)'],
    ]);
  });

  it('un paquete nuevo que no se traería no sale: no_se_trae, vencido o sin nada que dar', () => {
    const despues = datos({
      paquetes: [paquete(), paquete({ codigo: 'P-2', producto: 'Promo' }), paquete({ codigo: 'P-3', venceEl: '2026-12-29' }), paquete({ codigo: 'P-4', restantes: 0 })],
    });
    expect(ciclo(datos(), despues)).toEqual([]);
  });

  it('sin descuento al reservar, el saldo es R', () => {
    const lista = ciclo(datos({ reservas: [] }), datos({ paquetes: [paquete({ restantes: 4 })] }), SIN_DESCUENTO);
    expect(tipos(lista)).toEqual(['reserva_nueva', 'restantes']);
    expect(lista[1].queHacer).toContain('que le queden 3 clases');
  });

  it('las reservas antes del corte y las que no son de grupo no cuentan', () => {
    const previa = reserva({ idAcuity: 'A-0', fecha: '2026-12-29', hora: '18:00' });
    const privada = reserva({ idAcuity: 'A-7', tipo: 'Privada', fecha: '2027-01-05' });
    const antes = datos({ reservas: [previa, reserva()] });
    const despues = datos({ reservas: [{ ...previa, cancelada: true }, reserva(), privada] });
    expect(ciclo(antes, despues)).toEqual([]);
  });

  it('sin ningún tipo de grupo en el export de después, se niega', () => {
    expect(() => comparar(datos(), datos({ decisiones: [] }))).toThrow(ErrorAcuity);
  });

  it('los correos se comparan limpios', () => {
    const despues = datos({ paquetes: [paquete({ correo: '  ANA@Ejemplo.MX ' })], reservas: [reserva({ correo: ' Ana@EJEMPLO.mx' })] });
    expect(comparar(datos(), despues)).toEqual([]);
  });

  it('el orden: cancelar, vencimientos, reservas, ajustes y al final lo de a mano; dentro, por correo, fecha y hora', () => {
    const filas = [
      reserva({ idAcuity: 'A-3', fecha: '2027-01-06' }),
      reserva({ idAcuity: 'A-2', fecha: '2027-01-04', hora: '09:00' }),
      reserva(),
    ];
    const despues = datos({ paquetes: [paquete({ restantes: 3 })], reservas: filas });
    const alReves = datos({ paquetes: [paquete({ restantes: 3 })], reservas: [...filas].reverse() });
    const ids = (xs: Diferencia[]) => xs.map((d) => d.idAcuity);
    expect(ids(ciclo(datos(), despues))).toEqual(['A-2', 'A-3']);
    expect(ids(comparar(datos(), alReves))).toEqual(['A-2', 'A-3']);
    // La cancelación de una fecha posterior va antes que la reserva nueva de una anterior: le deja la clase con qué pagarla.
    const sinClases = datos({ paquetes: [paquete({ restantes: 0 })], reservas: [reserva({ fecha: '2027-01-10' })] });
    const cambio = datos({ paquetes: [paquete({ restantes: 0 })], reservas: [reserva({ fecha: '2027-01-10', cancelada: true }), reserva({ idAcuity: 'A-9', fecha: '2027-01-05' })] });
    expect(tipos(ciclo(sinClases, cambio))).toEqual(['reserva_cancelada', 'reserva_nueva']);
    // Lo de a mano va después de todo lo automático, aunque sea de una alumna anterior.
    const mezcla = datos({
      clientas: [],
      paquetes: [paquete({ restantes: 4 }), paquete({ codigo: 'P-2', correo: 'bea@ejemplo.mx', restantes: 4 })],
      reservas: [reserva({ correo: 'zoe@ejemplo.mx', codigo: '', pagada: true, idAcuity: 'Z-1' }), reserva({ idAcuity: 'B-1', correo: 'bea@ejemplo.mx', codigo: 'P-2', fecha: '2027-01-06' })],
    });
    const lista = comparar(datos({ clientas: [], paquetes: [paquete(), paquete({ codigo: 'P-2', correo: 'bea@ejemplo.mx' })], reservas: [] }), mezcla);
    expect(lista.map((d) => [d.correo, d.acciones.length > 0])).toEqual([
      ['bea@ejemplo.mx', true],
      ['ana@ejemplo.mx', true],
      ['zoe@ejemplo.mx', false],
    ]);
  });
});

describe('compararExports: comparar corre con LÜMA ya abierto', () => {
  /** Ana reservó en LÜMA la clase del 2 de enero a las 7:00 (no está en Acuity): a su `P-1` le queda una menos. */
  const reservoEnLuma = (l: Luma) => {
    const p = delCodigo(l, 'P-1');
    p.balance -= 1;
    l.reservas.push({ correo: 'ana@ejemplo.mx', fecha: '2027-01-02', hora: '07:00', paqueteId: p.id });
    return p;
  };

  it('«que le queden 6» dice cuántas le deben quedar antes; si en LÜMA reservó desde la importación, no se hace y no le regala una clase', () => {
    const antes = datos();
    const despues = datos({ paquetes: [paquete({ restantes: 6 })] }); // en Acuity le dieron una
    const lista = comparar(antes, despues);
    expect(lista.map((d) => d.acciones)).toEqual([[{ hacer: 'ajustar', correo: 'ana@ejemplo.mx', codigo: 'P-1', quedan: 6, debeDecir: { quedan: 5, vence: '2027-01-31' } }]]);
    const l = importado(antes);
    const p = reservoEnLuma(l);
    expect(seguir(l, lista, despues, O)).toEqual(['ana@ejemplo.mx']);
    expect(p.balance, 'el panel dice 4 y no 5: queda a mano, sin regalarle una clase').toBe(4);
  });

  it('si el panel no dice lo del paso, ni ese paso ni los que siguen de esa alumna; los de las demás, sí', () => {
    const deBea = paquete({ codigo: 'P-2', correo: 'bea@ejemplo.mx' });
    const antes = datos({ paquetes: [paquete(), deBea] });
    // Ana reservó el 6 en Acuity y le dieron una (le siguen quedando 5); a Bea le quitaron una.
    const despues = datos({ paquetes: [paquete(), { ...deBea, restantes: 4 }], reservas: [reserva(), reserva({ idAcuity: 'A-2', fecha: '2027-01-06' })] });
    const lista = comparar(antes, despues);
    expect(lista.map((d) => [d.tipo, d.correo, d.acciones])).toEqual([
      ['reserva_nueva', 'ana@ejemplo.mx', [{ hacer: 'reservar', correo: 'ana@ejemplo.mx', fecha: '2027-01-06', hora: '08:00', codigo: 'P-1', debeDecir: { paquete: '8 clases', quedan: 5 } }]],
      ['restantes', 'ana@ejemplo.mx', [{ hacer: 'ajustar', correo: 'ana@ejemplo.mx', codigo: 'P-1', quedan: 5, debeDecir: { quedan: 4, vence: '2027-01-31' } }]],
      ['restantes', 'bea@ejemplo.mx', [{ hacer: 'ajustar', correo: 'bea@ejemplo.mx', codigo: 'P-2', quedan: 4, debeDecir: { quedan: 5, vence: '2027-01-31' } }]],
    ]);
    const l = importado(antes);
    const p = reservoEnLuma(l);
    expect(seguir(l, lista, despues, O)).toEqual(['ana@ejemplo.mx']);
    expect(p.balance).toBe(4);
    expect(l.reservas.some((r) => r.correo === 'ana@ejemplo.mx' && r.fecha === '2027-01-06')).toBe(false);
    expect(delCodigo(l, 'P-2').balance).toBe(4);
  });

  it('el vencimiento dice cuándo vence antes de cambiarlo', () => {
    const antes = datos();
    const despues = datos({ paquetes: [paquete({ venceEl: '2027-02-15' })] });
    const lista = comparar(antes, despues);
    const l = importado(antes);
    delCodigo(l, 'P-1').expiresOn = '2027-02-05'; // en LÜMA se congeló y se movió su vencimiento
    expect(seguir(l, lista, despues, O)).toEqual(['ana@ejemplo.mx']);
    expect(delCodigo(l, 'P-1').expiresOn).toBe('2027-02-05');
  });

  it('si su paquete tiene una reserva que va a mano, el vencimiento también va a mano', () => {
    // En Acuity le alargaron el paquete y reservó una clase de hoy (a mano: «La clase es hoy»).
    const despues = datos({ paquetes: [paquete({ restantes: 4, venceEl: '2027-02-15' })], reservas: [reserva(), reserva({ idAcuity: 'A-2', fecha: C, hora: '18:00' })] });
    const lista = ciclo(datos(), despues);
    expect(lista.map((d) => [d.tipo, d.acciones.length])).toEqual([['reserva_nueva', 0], ['restantes', 0]]);
    expect(lista[1].queHacer).toBe(
      'Revisar a mano, junto con sus clases de esta lista: en Acuity le quedan 4 clases en su paquete «8 clases», que vence el 15 de febrero; ' +
        'en LÜMA hoy: «8 clases» (le quedan 5 clases, vence el 31 de enero)',
    );
  });

  it('una cita a mano no saca a su paquete de la comparación: solo su lugar', () => {
    // Canceló tarde en Acuity (no se le devolvió): la cancelación va a mano y a su paquete le siguen quedando 5.
    const despues = datos({ reservas: [reserva({ cancelada: true })] });
    const o = { ...O, ahora: studioInstant('2027-01-04', '05:00') };
    const lista = ciclo(datos(), despues, o);
    expect(lista.map((d) => [d.tipo, d.acciones.length])).toEqual([['reserva_cancelada', 0]]);
    expect(quitados(lista, datos(), despues)).toEqual({ codigos: new Set(), lugares: new Set(['ana@ejemplo.mx 2027-01-04 08:00']) });
  });

  it('Ajustar abre solo el paquete que usa (el que vence primero): ajustar otro va a mano', () => {
    const p1 = paquete({ restantes: 8 }); // vence el 31 de enero
    const p2 = paquete({ codigo: 'P-2', restantes: 8, venceEl: '2027-01-20' }); // el que usa
    const antes = datos({ paquetes: [p1, p2], reservas: [] });
    const lista = ciclo(antes, datos({ paquetes: [{ ...p1, restantes: 6 }, p2], reservas: [] }));
    expect(lista.map((d) => [d.tipo, d.codigo, d.queHacer, d.acciones])).toEqual([
      [
        'restantes', 'P-1',
        'Revisar a mano: en Acuity le quedan 6 clases en su paquete «8 clases», que vence el 31 de enero; en LÜMA hoy: «8 clases» (le quedan 8 clases, vence el 31 de enero). ' +
          'El panel solo ajusta el paquete que usa: «8 clases» (vence el 20 de enero)',
        [],
      ],
    ]);
    // El que usa, sí.
    const usa = ciclo(antes, datos({ paquetes: [p1, { ...p2, restantes: 6 }], reservas: [] }));
    expect(usa.map((d) => d.acciones)).toEqual([[{ hacer: 'ajustar', correo: 'ana@ejemplo.mx', codigo: 'P-2', quedan: 6, debeDecir: { quedan: 8, vence: '2027-01-20' } }]]);
    // Dos que vencen el mismo día: no se sabe cuál abre.
    const gemelos = datos({ paquetes: [p1, { ...p2, venceEl: '2027-01-31' }], reservas: [] });
    const empate = ciclo(gemelos, datos({ paquetes: [p1, { ...p2, venceEl: '2027-01-31', restantes: 6 }], reservas: [] }));
    expect(empate.map((d) => [d.acciones.length, d.queHacer.endsWith('No se sabe cuál de sus paquetes abre el panel al ajustar')])).toEqual([[0, true]]);
  });

  it('al reservar con un Ilimitado, el buscador dice solo «Ilimitado», aunque el paquete se llame de otro modo', () => {
    const mapa = MAPA.map((m) => (m.tipoLuma === 'ilimitado' ? { ...m, nombreEnLuma: 'Ilimitado mensual' } : m));
    const antes = datos({ mapa, paquetes: [ILIMITADO], reservas: [] });
    const lista = ciclo(antes, datos({ mapa, paquetes: [ILIMITADO] }));
    expect(lista.map((d) => [d.queHacer, d.acciones])).toEqual([
      [
        'Reservarle en el panel la clase del 4 de enero a las 8:00 AM. Antes, el panel debe decir «Ilimitado»',
        [{ hacer: 'reservar', correo: 'ana@ejemplo.mx', fecha: '2027-01-04', hora: '08:00', codigo: 'P-1', debeDecir: { paquete: 'Ilimitado', quedan: null } }],
      ],
    ]);
  });

  it('código vencido: la dueña cancela su única reserva y el paquete ya no se trae: se cancela y queda en 0, sin regalarle la clase', () => {
    const vencido = paquete({ venceEl: '2026-12-20' });
    const deBea = reserva({ idAcuity: 'B-1', correo: 'bea@ejemplo.mx', fecha: '2027-01-05' });
    const antes = datos({ paquetes: [vencido], reservas: [reserva(), deBea] });
    const despues = datos({ paquetes: [vencido], reservas: [reserva({ cancelada: true }), deBea] });
    const lista = ciclo(antes, despues);
    expect(lista.map((d) => [d.tipo, d.correo, d.queHacer, d.acciones])).toEqual([
      [
        'reserva_cancelada', 'ana@ejemplo.mx', 'Cancelarle en el panel la clase del 4 de enero a las 8:00 AM, sin cobrarle',
        [{ hacer: 'cancelar', correo: 'ana@ejemplo.mx', fecha: '2027-01-04', hora: '08:00' }],
      ],
      [
        'restantes', 'ana@ejemplo.mx',
        'Ajustar en el panel su paquete «8 clases» (vence el 4 de enero): que le queden 0 clases (en Acuity venció el 20 de diciembre). ' +
          'Antes, el panel debe decir que le queda 1 clase y que vence el 4 de enero',
        [{ hacer: 'ajustar', correo: 'ana@ejemplo.mx', codigo: 'P-1', quedan: 0, debeDecir: { quedan: 1, vence: '2027-01-04' } }],
      ],
      [
        'reserva_revisar', 'bea@ejemplo.mx',
        'Revisar con ella la clase del 5 de enero a las 8:00 AM: su reserva usa un paquete que no se trajo ' +
          '(Venció el 20 de diciembre en Acuity y su dueña no reserva con él desde el corte; las reservas de otras con él van a la lista de recepción)',
        [],
      ],
    ]);
  });

  it('código vencido: la reserva de otra no invita a dársela a la dueña', () => {
    const vencido = paquete({ venceEl: '2026-12-20' });
    const antes = datos({ paquetes: [vencido] });
    const despues = datos({ paquetes: [vencido], reservas: [reserva(), reserva({ idAcuity: 'B-1', correo: 'bea@ejemplo.mx', fecha: '2027-01-05' })] });
    expect(textos(ciclo(antes, despues))).toEqual([
      'Revisar con ella la clase del 5 de enero a las 8:00 AM: usaba el paquete P-1 de ana@ejemplo.mx, que venció el 20 de diciembre en Acuity: ' +
        'la clase no se le da a nadie; venderle o reservarle con su propio paquete',
    ]);
    // Con un código vigente, el texto de siempre (Acuity le descontó la clase de la otra: le quedan 4).
    expect(textos(comparar(datos(), datos({ paquetes: [paquete({ restantes: 4 })], reservas: [reserva(), reserva({ idAcuity: 'B-1', correo: 'bea@ejemplo.mx', fecha: '2027-01-05' })] })))).toEqual([
      'Revisar con ella la clase del 5 de enero a las 8:00 AM: reservó con el paquete de ana@ejemplo.mx',
    ]);
  });

  it('Ilimitado vencido (solo sus citas): comparar lo sigue como el vencido de clases, con su nombre «N clases»', () => {
    const deClases = paquete({ venceEl: '2026-12-20' });
    const ilimitado = paquete({ producto: 'Ilimitado mensual', restantes: 'ilimitado', venceEl: '2026-12-20' });
    const otra = reserva({ idAcuity: 'A-2', fecha: '2027-01-06' });
    const deBea = reserva({ idAcuity: 'B-1', correo: 'bea@ejemplo.mx', fecha: '2027-01-05' });
    const sinNombre = (xs: Diferencia[]) =>
      xs.map((x) => [x.tipo, x.correo, x.queHacer.replace(/«[^»]*»/g, '«…»'), x.acciones.map((a) => (a.hacer === 'reservar' ? { ...a, debeDecir: { ...a.debeDecir, paquete: '…' } } : a))]);
    const casos: [string, ReservaAcuity[], ReservaAcuity[]][] = [
      ['cancela una de dos', [reserva(), otra], [reserva({ cancelada: true }), otra]],
      ['cancela la única', [reserva()], [reserva({ cancelada: true })]],
      ['reserva otra', [reserva()], [reserva(), otra]],
      ['mueve su reserva', [reserva()], [reserva({ fecha: '2027-01-06' })]],
      ['la de otra con su código', [reserva()], [reserva(), deBea]],
    ];
    for (const [caso, antes, despues] of casos) {
      const conIlimitado = ciclo(datos({ paquetes: [ilimitado], reservas: antes }), datos({ paquetes: [ilimitado], reservas: despues }));
      const conClases = ciclo(datos({ paquetes: [deClases], reservas: antes }), datos({ paquetes: [deClases], reservas: despues }));
      expect(sinNombre(conIlimitado), caso).toEqual(sinNombre(conClases));
    }
    // Cancela su única reserva: se cancela y queda en 0, como el de clases (antes de la decisión iba a mano).
    const unica = ciclo(datos({ paquetes: [ilimitado], reservas: [reserva()] }), datos({ paquetes: [ilimitado], reservas: [reserva({ cancelada: true })] }));
    expect(unica.map((d) => [d.tipo, d.queHacer])).toEqual([
      ['reserva_cancelada', 'Cancelarle en el panel la clase del 4 de enero a las 8:00 AM, sin cobrarle'],
      [
        'restantes',
        'Ajustar en el panel su paquete «1 clase» (vence el 4 de enero): que le queden 0 clases (en Acuity venció el 20 de diciembre). ' +
          'Antes, el panel debe decir que le queda 1 clase y que vence el 4 de enero',
      ],
    ]);
  });

  it('el panel deja de 0 a 200 clases: más va a mano', () => {
    const lista = ciclo(datos(), datos({ paquetes: [paquete({ restantes: 250 })] }));
    expect(lista.map((d) => [d.tipo, d.antes, d.despues, d.queHacer, d.acciones])).toEqual([
      [
        'restantes', '5', '250',
        'Revisar a mano: en Acuity le quedan 250 clases en su paquete «8 clases», que vence el 31 de enero; en LÜMA hoy: «8 clases» (le quedan 5 clases, vence el 31 de enero). ' +
          'El panel solo deja de 0 a 200 clases',
        [],
      ],
    ]);
    expect(ciclo(datos(), datos({ paquetes: [paquete({ restantes: 200 })] }))[0].acciones.length).toBe(1);
  });
});

it('la vigencia de los tipos de prueba cuadra con las fechas de arriba', () => {
  expect(daysBetween(C, addDays(C, 30))).toBe(30);
  expect(addDays(C, 30)).toBe('2027-01-29');
});

import { describe, expect, it } from 'vitest';
import { compararExports, type Accion, type Diferencia } from '@/lib/acuity/comparar';
import { aplicarCorreosDecididos } from '@/lib/acuity/cuentas';
import { ErrorAcuity } from '@/lib/acuity/errores';
import type { DatosAcuity, PaqueteAcuity, ReservaAcuity } from '@/lib/acuity/formato';
import { planearPaquetes, type TipoLuma } from '@/lib/acuity/paquetes';
import { pickPackage, ultimoDeLaFila, type PackageView } from '@/lib/booking/decide';
import { addDays, daysBetween } from '@/lib/booking/time';
import { datosDePrueba } from './helpers/acuity';

const C = '2026-12-30';
const SIN_DESCUENTO = { descuentaAlReservar: false };
type Opciones = { descuentaAlReservar: boolean } | undefined;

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
const comparar = (a: DatosAcuity, d: DatosAcuity, o?: Opciones) => compararExports(a, d, C, TIPOS, o).diferencias;
const tipos = (xs: Diferencia[]) => xs.map((x) => x.tipo);
const textos = (xs: Diferencia[]) => xs.map((x) => x.queHacer);
const ILIMITADO = paquete({ producto: 'Ilimitado mensual', restantes: 'ilimitado' });

/*
 * LÜMA como lo deja la importación y lo que hace el panel, contado aparte de `comparar.ts`: los paquetes de
 * `planearPaquetes` con las reservas de su dueña (R21 = false: cada reserva sale del paquete de su código). Los ids van
 * al revés del orden de los códigos, para que un empate en `pickPackage` no salga igual que en `comparar.ts` por suerte.
 */
type PaqueteL = PackageView & { codigo: string; correo: string };
type ReservaL = { correo: string; fecha: string; hora: string; paqueteId: string };
type Luma = { paquetes: PaqueteL[]; deCodigo: Map<string, string>; reservas: ReservaL[]; dados: number };

function importado(d: DatosAcuity, o?: Opciones): Luma {
  const limpios = aplicarCorreosDecididos(d);
  const { paquetes } = planearPaquetes(limpios, new Map(), TIPOS, C, o);
  const codigos = paquetes.map((p) => p.codigo).sort().reverse();
  const l: Luma = { paquetes: [], deCodigo: new Map(), reservas: [], dados: 0 };
  for (const p of paquetes) {
    const id = `L${codigos.indexOf(p.codigo)}`;
    const suyas = limpios.reservas.filter(
      (r) => !r.cancelada && r.fecha >= C && r.tipo === 'Reformer grupal' && (r.codigo || `suelta:${r.idAcuity}`) === p.codigo && r.correo === p.correo,
    );
    for (const r of suyas) l.reservas.push({ correo: p.correo, fecha: r.fecha, hora: r.hora, paqueteId: id });
    l.paquetes.push({
      id, codigo: p.codigo, correo: p.correo, classes: p.clases, balance: p.clases === null ? 0 : p.clases - suyas.length,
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

/** Una acción del panel, con sus reglas: reservar con `pickPackage`, «Ajustar» (`ajustarPaquete`) y la cortesía con su fila. */
function hacer(l: Luma, a: Accion) {
  const suyos = l.paquetes.filter((p) => p.correo === a.correo);
  switch (a.hacer) {
    case 'cancelar': {
      const i = l.reservas.findIndex((r) => r.correo === a.correo && r.fecha === a.fecha && r.hora === a.hora);
      expect(i, `no hay reserva de ${a.correo} el ${a.fecha} ${a.hora}`).toBeGreaterThanOrEqual(0);
      const p = l.paquetes.find((x) => x.id === l.reservas[i].paqueteId)!;
      if (p.classes !== null) p.balance += 1;
      l.reservas.splice(i, 1);
      break;
    }
    case 'reservar': {
      expect(l.reservas.some((r) => r.correo === a.correo && r.fecha === a.fecha && r.hora === a.hora)).toBe(false);
      const usadas: Record<string, number> = {};
      for (const r of l.reservas) if (r.correo === a.correo && r.fecha === a.fecha) usadas[r.paqueteId] = (usadas[r.paqueteId] ?? 0) + 1;
      const p = pickPackage(suyos, a.fecha, usadas, { ilimitadoPorDia: 1 }) as PaqueteL | null;
      expect(p, `el panel no tiene con qué reservarle a ${a.correo} el ${a.fecha}`).not.toBeNull();
      if (p!.classes !== null) p!.balance -= 1;
      l.reservas.push({ correo: a.correo, fecha: a.fecha, hora: a.hora, paqueteId: p!.id });
      break;
    }
    case 'ajustar': {
      const p = delCodigo(l, a.codigo);
      expect(p.correo).toBe(a.correo);
      expect(p.followsId !== null && p.startsOn > C, 'ese paquete espera en fila: el panel no lo ajusta').toBe(false);
      if (a.quedan !== undefined) {
        expect(p.classes, 'un Ilimitado no lleva cuenta de clases').not.toBeNull();
        expect(Number.isInteger(a.quedan) && a.quedan >= 0).toBe(true);
        p.balance = a.quedan;
      }
      if (a.vence !== undefined) {
        expect(a.vence >= p.startsOn, 'no puede vencer antes de empezar').toBe(true);
        expect(l.reservas.some((r) => r.paqueteId === p.id && r.fecha > a.vence!), 'tiene una clase después').toBe(false);
        p.expiresOn = a.vence;
      }
      break;
    }
    case 'cortesia': {
      const t = TIPOS.find((x) => x.key === a.tipo)!;
      const lider = ultimoDeLaFila(suyos, C);
      const startsOn = lider ? addDays(lider.expiresOn, 1) : C;
      const id = `N${++l.dados}`;
      l.paquetes.push({
        id, codigo: a.codigo, correo: a.correo, classes: t.classes, balance: t.classes ?? 0, startsOn,
        expiresOn: addDays(startsOn, t.validityDays), pauses: [], followsId: lider?.id ?? null, validityDays: t.validityDays, grantedAt: l.dados,
      });
      l.deCodigo.set(a.codigo, id);
      break;
    }
  }
}

/** Lo que se compara al final: lo de cada código (dueña, cuántas le quedan y vencimiento) y sus reservas. */
function estado(l: Luma, quitar: (codigo: string) => boolean = () => false) {
  const paquetes = new Map<string, { correo: string; quedan: number | null; vence: string }>();
  for (const [codigo, id] of l.deCodigo) {
    const p = l.paquetes.find((x) => x.id === id)!;
    if (quitar(codigo) || (p.classes !== null && p.balance === 0)) continue;
    paquetes.set(codigo, { correo: p.correo, quedan: p.classes === null ? null : p.balance, vence: p.expiresOn });
  }
  return { paquetes, reservas: l.reservas.map((r) => `${r.correo} ${r.fecha} ${r.hora}`).sort() };
}

/**
 * Compara y sigue la lista en orden, como recepción en el panel: cada paso se puede hacer y, al final, cada paquete y cada
 * reserva quedan como los traería el export de después (también el vencimiento). La clase suelta que ya no sale queda a
 * criterio de recepción (si canceló tarde o se le devolvió el pago), y `reserva_revisar` sin acciones se atiende a mano.
 */
function ciclo(antes: DatosAcuity, despues: DatosAcuity, o?: Opciones): Diferencia[] {
  const lista = comparar(antes, despues, o);
  const l = importado(antes, o);
  for (const d of lista) for (const a of d.acciones) hacer(l, a);
  const meta = importado(despues, o);
  const aMano = new Set(lista.filter((d) => d.tipo === 'reserva_revisar' && d.acciones.length === 0).map((d) => d.idAcuity));
  const sinTocar = despues.reservas.filter((r) => aMano.has(r.idAcuity)).map((r) => `${aplicarCorreosDecididos(despues).reservas.find((x) => x.idAcuity === r.idAcuity)!.correo} ${r.fecha} ${r.hora}`);
  const esperado = estado(meta);
  const queda = estado(l, (codigo) => codigo.startsWith('suelta:') && !meta.deCodigo.has(codigo));
  expect(queda.paquetes).toEqual(esperado.paquetes);
  expect(queda.reservas).toEqual(esperado.reservas.filter((r) => !sinTocar.includes(r)));
  return lista;
}

describe('compararExports: siguiendo las instrucciones en el panel, todo queda como en Acuity', () => {
  it('sin cambios da una lista vacía', () => {
    expect(ciclo(datos(), datos())).toEqual([]);
  });

  it('(a) reserva nueva: Acuity bajó R y LÜMA la reserva', () => {
    const lista = ciclo(datos({ reservas: [] }), datos({ paquetes: [paquete({ restantes: 4 })] }));
    expect(lista).toEqual([
      {
        tipo: 'reserva_nueva', correo: 'ana@ejemplo.mx', codigo: 'P-1', idAcuity: 'A-1', antes: 'no estaba',
        despues: '4 de enero a las 8:00 AM', queHacer: 'Reservarle en el panel la clase del 4 de enero a las 8:00 AM',
        acciones: [{ hacer: 'reservar', correo: 'ana@ejemplo.mx', fecha: '2027-01-04', hora: '08:00' }],
      },
    ]);
  });

  it('(b) cancelación a tiempo: Acuity devolvió la clase', () => {
    const lista = ciclo(datos(), datos({ paquetes: [paquete({ restantes: 6 })], reservas: [reserva({ cancelada: true })] }));
    expect(textos(lista)).toEqual(['Cancelarle en el panel la clase del 4 de enero a las 8:00 AM, sin cobrarle']);
    expect(lista[0].acciones).toEqual([{ hacer: 'cancelar', correo: 'ana@ejemplo.mx', fecha: '2027-01-04', hora: '08:00' }]);
  });

  it('(c) cancelación tarde con R = 0: primero cancelar, luego que le queden 0', () => {
    const antes = datos({ paquetes: [paquete({ restantes: 0 })] });
    const despues = datos({ paquetes: [paquete({ restantes: 0 })], reservas: [reserva({ cancelada: true })] });
    const lista = ciclo(antes, despues);
    expect(tipos(lista)).toEqual(['reserva_cancelada', 'restantes']);
    expect(lista[1].queHacer).toBe(
      'Ajustar en el panel su paquete «8 clases» (vence el 31 de enero): que le queden 0 clases (en Acuity le siguen quedando 0)',
    );
  });

  it('(d) movida: cancelar y reservar en una sola instrucción', () => {
    const lista = ciclo(datos(), datos({ reservas: [reserva({ fecha: '2027-01-06', hora: '18:00' })] }));
    expect(lista).toEqual([
      {
        tipo: 'reserva_movida', correo: 'ana@ejemplo.mx', codigo: 'P-1', idAcuity: 'A-1',
        antes: '4 de enero a las 8:00 AM', despues: '6 de enero a las 6:00 PM',
        queHacer: 'Cancelarle en el panel la clase del 4 de enero a las 8:00 AM, sin cobrarle. Reservarle en el panel la clase del 6 de enero a las 6:00 PM',
        acciones: [
          { hacer: 'cancelar', correo: 'ana@ejemplo.mx', fecha: '2027-01-04', hora: '08:00' },
          { hacer: 'reservar', correo: 'ana@ejemplo.mx', fecha: '2027-01-06', hora: '18:00' },
        ],
      },
    ]);
  });

  it('(e) paquete nuevo con otro vigente: el panel lo dejaría en fila, así que se baja el otro a 0 y se le regresa', () => {
    const despues = datos({
      paquetes: [paquete(), paquete({ codigo: 'P-2', restantes: 3, venceEl: '2027-01-20' })],
      reservas: [reserva(), reserva({ idAcuity: 'A-2', codigo: 'P-2', fecha: '2027-01-05' })],
    });
    const lista = ciclo(datos(), despues);
    expect(tipos(lista)).toEqual(['paquete_nuevo', 'reserva_nueva']);
    expect(textos(lista)).toEqual([
      'Para que el panel no lo deje en fila, ajustar en el panel su paquete «8 clases» (vence el 31 de enero): que le queden 0 clases. ' +
        'Darle de cortesía el paquete «8 clases». Ajustarlo: que le queden 4 clases y que venza el 20 de enero. ' +
        'Volver a ajustar su paquete «8 clases» (vence el 31 de enero): que le queden 5 clases',
      'Reservarle en el panel la clase del 5 de enero a las 8:00 AM',
    ]);
  });

  it('(f) Acuity cambió R sin reservas: que le queden las de ahora', () => {
    const lista = ciclo(datos(), datos({ paquetes: [paquete({ restantes: 4 })] }));
    expect(textos(lista)).toEqual([
      'Ajustar en el panel su paquete «8 clases» (vence el 31 de enero): que le queden 4 clases (en Acuity le quedaban 5 y ahora 4)',
    ]);
  });

  it('(g) la cita pasa a otra con el código de ana: se cancela a ana y se revisa con la otra', () => {
    const despues = datos({ reservas: [reserva({ correo: 'bea@ejemplo.mx' })] });
    const r = compararExports(datos(), despues, C, TIPOS);
    expect(r.diferencias.map((d) => [d.tipo, d.correo])).toEqual([
      ['reserva_cancelada', 'ana@ejemplo.mx'],
      ['reserva_revisar', 'bea@ejemplo.mx'],
    ]);
    expect(r.diferencias[1].queHacer).toBe('Revisar con ella la clase del 4 de enero a las 8:00 AM: reservó con el paquete de ana@ejemplo.mx');
    expect(r.diferencias[1].acciones).toEqual([]);
    // Mismo nombre y celular que ana (datos de omisión): también sale el par para decidir.
    expect(r.pendientes.map((p) => [p.tipo, p.clave])).toEqual([['codigo', 'P-1'], ['par', 'ana@ejemplo.mx|bea@ejemplo.mx']]);
    expect(r.avisos).toEqual([]);
    ciclo(datos(), despues);
  });

  it('(h) cambio de vencimiento, antes de reservar', () => {
    const lista = ciclo(datos(), datos({ paquetes: [paquete({ venceEl: '2027-02-15' })] }));
    expect(lista.map((d) => [d.tipo, d.queHacer])).toEqual([
      ['vencimiento', 'Cambiarle el vencimiento a su paquete «8 clases»: del 31 de enero al 15 de febrero'],
    ]);
    expect(lista[0].acciones).toEqual([{ hacer: 'ajustar', correo: 'ana@ejemplo.mx', codigo: 'P-1', vence: '2027-02-15' }]);
    const mismoMes = comparar(datos({ paquetes: [paquete({ venceEl: '2027-01-20' })], reservas: [] }), datos({ reservas: [] }));
    expect(mismoMes[0].queHacer).toBe('Cambiarle el vencimiento a su paquete «8 clases»: del 20 al 31 de enero');
    // La reserva nueva cae después del vencimiento de antes: se alarga primero.
    const despues = datos({ paquetes: [paquete({ restantes: 4, venceEl: '2027-02-15' })], reservas: [reserva(), reserva({ idAcuity: 'A-2', fecha: '2027-02-10' })] });
    expect(tipos(ciclo(datos(), despues))).toEqual(['vencimiento', 'reserva_nueva']);
  });

  it('una cita nueva se decide como en la importación; la suelta sin paquete se da de cortesía', () => {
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
    expect(lista.map((d) => [d.correo, d.tipo, d.queHacer])).toEqual([
      ['bea@ejemplo.mx', 'reserva_nueva', 'Darle de cortesía el paquete «Clase suelta». Reservarle en el panel la clase del 5 de enero a las 8:00 AM'],
      ['cami@ejemplo.mx', 'reserva_revisar', 'Revisar con ella la clase del 5 de enero a las 8:00 AM: no tiene con qué pagarla (venderle y reservarle en el panel)'],
      ['dani@ejemplo.mx', 'reserva_revisar', 'Atender a mano la clase del 5 de enero a las 8:00 AM: su cuenta no se trajo'],
      ['eva@ejemplo.mx', 'reserva_revisar', 'Revisar con ella la clase del 5 de enero a las 8:00 AM: su reserva usa un paquete que no se trajo (Promoción vieja)'],
    ]);
  });

  it('la suelta nueva de quien ya tiene paquete: el panel la toma de ese, que se ajusta al final', () => {
    const despues = datos({ reservas: [reserva(), reserva({ idAcuity: 'S-1', codigo: '', pagada: true, fecha: '2027-01-05' })] });
    const lista = ciclo(datos(), despues);
    expect(lista.map((d) => [d.tipo, d.queHacer])).toEqual([
      [
        'reserva_revisar',
        'Reservarle en el panel la clase del 5 de enero a las 8:00 AM. En Acuity la pagó sin paquete; el panel la toma de su paquete «8 clases» (vence el 31 de enero), que se ajusta al final de la lista',
      ],
      ['restantes', 'Ajustar en el panel su paquete «8 clases» (vence el 31 de enero): que le queden 5 clases (en Acuity le siguen quedando 5)'],
    ]);
  });

  it('la misma cita cambia de dueña tras sus datos: cancelar a una y reservar a la otra', () => {
    const antes = datos({ paquetes: [paquete(), paquete({ codigo: 'P-2', correo: 'bea@ejemplo.mx' })] });
    const despues = datos({
      paquetes: [paquete({ restantes: 6 }), paquete({ codigo: 'P-2', correo: 'bea@ejemplo.mx', restantes: 4 })],
      reservas: [reserva({ correo: 'bea@ejemplo.mx', codigo: 'P-2' })],
    });
    const lista = ciclo(antes, despues);
    expect(lista.map((d) => [d.tipo, d.correo, d.codigo])).toEqual([
      ['reserva_cancelada', 'ana@ejemplo.mx', 'P-1'],
      ['reserva_nueva', 'bea@ejemplo.mx', 'P-2'],
    ]);
  });

  it('B: un paquete que pasa a quien reserva (caso=codigo): a ana que le queden 0 y a bea uno de cortesía', () => {
    const despues = datos({
      paquetes: [paquete({ restantes: 4 })],
      reservas: [reserva({ idAcuity: 'A-5', correo: 'bea@ejemplo.mx' })],
      decisiones: [
        { caso: 'tipo_grupo', tipo: 'Reformer grupal' },
        { caso: 'codigo', clave: 'P-1', decision: 'de_quien_reserva', correo: null },
      ],
    });
    const lista = ciclo(datos({ reservas: [] }), despues);
    expect(lista.map((d) => [d.tipo, d.correo, d.queHacer])).toEqual([
      [
        'paquete_cambia_de_duena', 'bea@ejemplo.mx',
        'A ana@ejemplo.mx: ajustar en el panel su paquete «8 clases» (vence el 31 de enero): que le queden 0 clases. ' +
          'Darle de cortesía el paquete «8 clases». Ajustarlo: que le queden 5 clases y que venza el 31 de enero',
      ],
      ['reserva_nueva', 'bea@ejemplo.mx', 'Reservarle en el panel la clase del 4 de enero a las 8:00 AM'],
    ]);
  });

  it('B: pasa a quien ya tiene su paquete: primero se cancela lo de la otra, y la cortesía no queda en fila', () => {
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
    expect(tipos(lista)).toEqual(['reserva_cancelada', 'paquete_cambia_de_duena', 'reserva_revisar', 'restantes', 'restantes']);
    expect(lista[1].queHacer).toBe(
      'A ana@ejemplo.mx: ajustar en el panel su paquete «8 clases» (vence el 31 de enero): que le queden 0 clases. ' +
        'Para que el panel no lo deje en fila, ajustar en el panel su paquete «8 clases» (vence el 25 de enero): que le queden 0 clases. ' +
        'Darle de cortesía el paquete «8 clases». Ajustarlo: que le queden 5 clases y que venza el 31 de enero. ' +
        'Volver a ajustar su paquete «8 clases» (vence el 25 de enero): que le queden 2 clases',
    );
  });

  it('B: de Ilimitado a clases y al revés: cancelar sus reservas, cerrar el de antes y darle uno de cortesía', () => {
    const lista = ciclo(datos({ paquetes: [ILIMITADO] }), datos({ paquetes: [paquete({ restantes: 3 })] }));
    expect(lista.map((d) => [d.tipo, d.queHacer])).toEqual([
      ['reserva_cancelada', 'Cancelarle en el panel la clase del 4 de enero a las 8:00 AM, sin cobrarle'],
      [
        'restantes',
        'Cambiarle el vencimiento a su paquete «Ilimitado»: del 31 de enero al 29 de diciembre. ' +
          'Darle de cortesía el paquete «8 clases». Ajustarlo: que le queden 4 clases y que venza el 31 de enero',
      ],
      ['reserva_nueva', 'Reservarle en el panel la clase del 4 de enero a las 8:00 AM'],
    ]);
    const vuelta = ciclo(datos({ paquetes: [paquete({ restantes: 3 })] }), datos({ paquetes: [ILIMITADO] }));
    expect(textos(vuelta)).toEqual([
      'Cancelarle en el panel la clase del 4 de enero a las 8:00 AM, sin cobrarle',
      'Ajustar en el panel su paquete «8 clases» (vence el 31 de enero): que le queden 0 clases. ' +
        'Darle de cortesía el paquete «Ilimitado». Ajustarlo: que venza el 31 de enero',
      'Reservarle en el panel la clase del 4 de enero a las 8:00 AM',
    ]);
  });

  it('B: el Ilimitado que empezó el día del corte no se puede cerrar en el panel: se revisa a mano', () => {
    const lista = comparar(datos({ paquetes: [{ ...ILIMITADO, compradoEl: null }] }), datos({ paquetes: [paquete({ restantes: 3 })] }));
    expect(lista.map((d) => [d.tipo, d.queHacer, d.acciones])).toEqual([
      [
        'restantes',
        'Revisar a mano su paquete «Ilimitado» (vence el 31 de enero): en Acuity ahora es de clases (le quedan 3), y el panel no lo puede cerrar porque empezó el día del corte',
        [],
      ],
    ]);
  });

  it('paquete nuevo Ilimitado de quien no tiene otro', () => {
    const despues = datos({ paquetes: [paquete(), { ...ILIMITADO, codigo: 'P-3', correo: 'bea@ejemplo.mx', venceEl: '2027-02-10' }] });
    const lista = ciclo(datos(), despues);
    expect(lista.map((d) => [d.tipo, d.correo, d.queHacer])).toEqual([
      ['paquete_nuevo', 'bea@ejemplo.mx', 'Darle de cortesía el paquete «Ilimitado». Ajustarlo: que venza el 10 de febrero'],
    ]);
  });

  it('paquete nuevo de quien tiene un Ilimitado vigente: el panel lo dejaría en fila y no se puede ajustar, se revisa a mano', () => {
    const antes = datos({ paquetes: [ILIMITADO], reservas: [] });
    const despues = datos({ paquetes: [ILIMITADO, paquete({ codigo: 'P-2', restantes: 4, venceEl: '2027-01-20' })], reservas: [] });
    const lista = comparar(antes, despues);
    expect(lista.map((d) => [d.tipo, d.queHacer, d.acciones])).toEqual([
      [
        'paquete_nuevo',
        'Revisar a mano: darle su paquete «8 clases» (4 clases, vence el 20 de enero). Tiene vigente su paquete «Ilimitado» (vence el 31 de enero), y el panel dejaría el nuevo en fila',
        [],
      ],
    ]);
  });

  it('A: el panel reserva con el que vence antes; si no es el de Acuity, se dice y se ajustan los dos al final', () => {
    const p1 = paquete({ restantes: 3, venceEl: '2027-01-20' });
    const p2 = paquete({ codigo: 'P-2', restantes: 5 });
    const antes = datos({ paquetes: [p1, p2], reservas: [] });
    // En Acuity reservó con P-2 y además le quitaron una a mano de P-2.
    const despues = datos({ paquetes: [p1, { ...p2, restantes: 3 }], reservas: [reserva({ codigo: 'P-2' })] });
    const lista = ciclo(antes, despues);
    expect(lista.map((d) => [d.tipo, d.codigo, d.queHacer])).toEqual([
      [
        'reserva_revisar', 'P-2',
        'Reservarle en el panel la clase del 4 de enero a las 8:00 AM. El panel la toma de su paquete «8 clases» (vence el 20 de enero), ' +
          'y en Acuity la reservó con «8 clases» (vence el 31 de enero): los dos se ajustan al final de la lista',
      ],
      ['restantes', 'P-1', 'Ajustar en el panel su paquete «8 clases» (vence el 20 de enero): que le queden 3 clases (en Acuity le siguen quedando 3)'],
      ['restantes', 'P-2', 'Ajustar en el panel su paquete «8 clases» (vence el 31 de enero): que le queden 3 clases (en Acuity le quedaban 5 y ahora 3)'],
    ]);
    expect(lista[0].acciones).toEqual([{ hacer: 'reservar', correo: 'ana@ejemplo.mx', fecha: '2027-01-04', hora: '08:00' }]);
  });

  it('A: movida que el panel toma de otro paquete', () => {
    const p1 = paquete({ restantes: 3, venceEl: '2027-01-20' });
    const p2 = paquete({ codigo: 'P-2', restantes: 5 });
    const antes = datos({ paquetes: [p1, p2], reservas: [reserva({ codigo: 'P-2', fecha: '2027-01-25' })] });
    const despues = datos({ paquetes: [p1, p2], reservas: [reserva({ codigo: 'P-2', fecha: '2027-01-06' })] });
    const lista = ciclo(antes, despues);
    expect(tipos(lista)).toEqual(['reserva_revisar', 'restantes', 'restantes']);
    expect(lista[0].antes).toBe('25 de enero a las 8:00 AM');
    expect(lista[0].queHacer).toBe(
      'Cancelarle en el panel la clase del 25 de enero a las 8:00 AM, sin cobrarle. Reservarle en el panel la clase del 6 de enero a las 8:00 AM. ' +
        'El panel la toma de su paquete «8 clases» (vence el 20 de enero), y en Acuity la reservó con «8 clases» (vence el 31 de enero): los dos se ajustan al final de la lista',
    );
  });

  it('A: dos paquetes que el panel no distingue (vencen y empiezan el mismo día): se ajustan los dos al final', () => {
    const p1 = paquete({ restantes: 2 });
    const p2 = paquete({ codigo: 'P-2', restantes: 5 });
    const antes = datos({ paquetes: [p1, p2], reservas: [] });
    const despues = datos({ paquetes: [p1, { ...p2, restantes: 4 }], reservas: [reserva({ codigo: 'P-2' })] });
    const lista = ciclo(antes, despues);
    expect(tipos(lista)).toEqual(['reserva_revisar', 'restantes']);
    expect(lista[0].queHacer).toBe(
      'Reservarle en el panel la clase del 4 de enero a las 8:00 AM. El panel la toma de uno de sus paquetes que vencen el 31 de enero (no se sabe cuál): se ajustan al final de la lista',
    );
    expect(lista[1].queHacer).toBe(
      'Ajustar en el panel sus 2 paquetes «8 clases» que vencen el 31 de enero (no se distinguen): que a uno le queden 2 clases y al otro 4 clases',
    );
  });

  it('A: sin clases con qué reservarla en el panel, primero se le da una', () => {
    const antes = datos({ paquetes: [paquete({ restantes: 0 })] });
    const despues = datos({ paquetes: [paquete({ restantes: 0 })], reservas: [reserva(), reserva({ idAcuity: 'A-2', fecha: '2027-01-06' })] });
    const lista = ciclo(antes, despues);
    expect(lista.map((d) => [d.tipo, d.queHacer])).toEqual([
      [
        'reserva_nueva',
        'Ajustar en el panel su paquete «8 clases» (vence el 31 de enero): que le queden 1 clase. Reservarle en el panel la clase del 6 de enero a las 8:00 AM',
      ],
    ]);
  });

  it('el Ilimitado ya usado ese día: el panel no deja reservar otra, se revisa a mano', () => {
    const despues = datos({ paquetes: [ILIMITADO], reservas: [reserva(), reserva({ idAcuity: 'A-2', hora: '09:00' })] });
    const lista = ciclo(datos({ paquetes: [ILIMITADO] }), despues);
    expect(lista.map((d) => [d.tipo, d.queHacer, d.acciones])).toEqual([
      ['reserva_revisar', 'Revisar con ella la clase del 4 de enero a las 9:00 AM: el panel no deja reservarle otra clase ese día con su Ilimitado', []],
    ]);
  });

  it('C: la suelta cancelada: si canceló tarde o se le devolvió el pago, que le queden 0', () => {
    const suelta = reserva({ idAcuity: 'S-1', codigo: '', pagada: true });
    const lista = ciclo(datos({ paquetes: [], reservas: [suelta] }), datos({ paquetes: [], reservas: [{ ...suelta, cancelada: true }] }));
    expect(textos(lista)).toEqual([
      'Cancelarle en el panel la clase del 4 de enero a las 8:00 AM, sin cobrarle; si canceló tarde o se le devolvió el pago, que le queden 0 en su clase suelta',
    ]);
  });

  it('D: avisa si el export de después no trae todas las decisiones del de antes', () => {
    const conPar = [{ caso: 'tipo_grupo', tipo: 'Reformer grupal' }, { caso: 'cuenta_existente', correo: 'eva@ejemplo.mx', decision: 'no_traer' }] as DatosAcuity['decisiones'];
    const r = compararExports(datos({ decisiones: conPar }), datos(), C, TIPOS);
    expect(r.avisos).toEqual([
      'decisiones.csv del export de después no trae 1 decisión del de antes (cuenta_existente eva@ejemplo.mx): se comparó con las de después',
    ]);
    expect(compararExports(datos(), datos({ decisiones: conPar }), C, TIPOS).avisos).toEqual([]);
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

  it('paquete_quitado: el código ya no sale; su reserva se cancela y se revisa', () => {
    const lista = comparar(datos(), datos({ paquetes: [] }));
    expect(lista.map((d) => [d.tipo, d.queHacer])).toEqual([
      ['reserva_cancelada', 'Cancelarle en el panel la clase del 4 de enero a las 8:00 AM, sin cobrarle'],
      ['reserva_revisar', 'Revisar con ella la clase del 4 de enero a las 8:00 AM: su reserva usa un paquete que no se trajo (no sale en el export)'],
      ['paquete_quitado', 'Revisar con ella: su paquete «8 clases» (vence el 31 de enero) ya no sale en Acuity'],
    ]);
  });

  it('paquete_quitado: el paquete sigue en Acuity pero ya no se trae, con su motivo', () => {
    // Las dos se comparan con las decisiones del de después: lo que cambia es el paquete (ahora es de un producto que no se trae).
    const lista = comparar(datos(), datos({ paquetes: [paquete({ producto: 'Promo' })] }));
    expect(lista.map((d) => [d.tipo, d.despues, d.queHacer])).toEqual([
      ['reserva_cancelada', 'cancelada', 'Cancelarle en el panel la clase del 4 de enero a las 8:00 AM, sin cobrarle'],
      ['reserva_revisar', '4 de enero a las 8:00 AM', 'Revisar con ella la clase del 4 de enero a las 8:00 AM: su reserva usa un paquete que no se trajo (Promoción vieja)'],
      ['paquete_quitado', 'ya no se trae', 'Revisar con ella: su paquete «8 clases» (vence el 31 de enero) ya no se trae (Promoción vieja)'],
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

  it('el orden: cancelar, paquetes, reservas y ajustes; dentro, por correo, fecha y hora, sin depender de los renglones', () => {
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
  });
});

it('la vigencia de los tipos de prueba cuadra con las fechas de arriba', () => {
  expect(daysBetween(C, addDays(C, 30))).toBe(30);
  expect(addDays(C, 30)).toBe('2027-01-29');
});

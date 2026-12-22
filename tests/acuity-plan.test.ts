import { describe, expect, it } from 'vitest';
import { saldoEsperado } from '@/lib/acuity/aplicar';
import { ErrorAcuity } from '@/lib/acuity/errores';
import type { DatosAcuity, Decision, PaqueteAcuity, ReservaAcuity } from '@/lib/acuity/formato';
import type { FotoBase } from '@/lib/acuity/foto';
import { armarPlan, correosDeLosDatos, EXIGIR_QUE_SE_ELIJA_EL_DEL_CODIGO, hashDelPlan, MUESTRA_TOMADA, type Plan } from '@/lib/acuity/plan';
import { pickPackage, type PackageView } from '@/lib/booking/decide';
import { studioInstant } from '@/lib/booking/time';
import { AHORA, CORTE, claseDePrueba, clasesDePrueba, datosDePrueba, EXPORTADO_EL, fotoDePrueba } from './helpers/acuity';

const C = CORTE;
const DIA = '2027-01-04'; // lunes
const GRUPO = 'Reformer grupal';
const key = (fecha: string, hora: string) => studioInstant(fecha, hora).toISOString();
const K8 = key(DIA, '08:00');

const MAPA: DatosAcuity['mapa'] = [
  { producto: '8 clases', tipoLuma: '8', nombreEnLuma: '', motivo: '' },
  { producto: 'Ilimitado mensual', tipoLuma: 'ilimitado', nombreEnLuma: '', motivo: '' },
  { producto: 'Clase muestra', tipoLuma: 'muestra', nombreEnLuma: '', motivo: '' },
  { producto: 'Regalo $500', tipoLuma: 'no_se_trae', nombreEnLuma: '', motivo: 'Es un regalo por monto: se cobra en caja' },
];
const GRUPO_D: Decision = { caso: 'tipo_grupo', tipo: GRUPO };

let fila = 100;
const paquete = (c: Partial<PaqueteAcuity> = {}): PaqueteAcuity => ({ ...datosDePrueba().paquetes[0], fila: fila++, ...c });
const reserva = (c: Partial<ReservaAcuity> = {}): ReservaAcuity => ({
  ...datosDePrueba().reservas[0], idAcuity: `A-${fila}`, fila: fila++, ...c,
});
const clienta = (correo: string, nombre: string, telefono: string) => ({ correo, nombre, apellido: 'Prueba', telefono, fila: fila++ });
const datos = (parcial: Partial<DatosAcuity> = {}) => datosDePrueba({ mapa: MAPA, ...parcial });
const armar = (d: DatosAcuity = datos(), f: FotoBase = fotoDePrueba(), descuentaAlReservar = true) =>
  armarPlan(d, f, { corte: C, exportHora: EXPORTADO_EL, descuentaAlReservar });
const de = (plan: Plan, id: string) => {
  const r = plan.reservas.find((x) => x.idAcuity === id);
  if (!r) throw new Error(`no está la reserva ${id}`);
  return r;
};
const paq = (plan: Plan, codigo: string) => {
  const p = plan.paquetes.find((x) => x.codigo === codigo);
  if (!p) throw new Error(`no se trajo ${codigo}`);
  return p;
};
function errores(f: () => unknown): string[] {
  try {
    f();
  } catch (e) {
    if (e instanceof ErrorAcuity) return e.lista;
    throw e;
  }
  throw new Error('no lanzó ErrorAcuity');
}
/**
 * Lo que T9 hará al aplicar (plan, Tarea 9): crea cada paquete del plan y, por cada reserva que entra, llama
 * `pickPackage([pkg], fecha, usedThatDay, reglas)` con el paquete recién creado y lo que ya lleva ese día. Si da otro o
 * null, la corrida se detiene: el plan dijo que entraba. Se recorren en el orden de `idAcuity` y al revés (T9 puede usar
 * otro: con `among = {el del código}` en el plan, cualquier orden pasa, porque solo se pide que ese paquete tenga con qué).
 */
function comoT9(plan: Plan, foto: FotoBase) {
  const entran = plan.reservas.filter((x) => x.entra);
  comoT9EnOrden(plan, foto, entran, 'en orden');
  comoT9EnOrden(plan, foto, [...entran].reverse(), 'al revés');
}
function comoT9EnOrden(plan: Plan, foto: FotoBase, entran: Plan['reservas'], orden: string) {
  const usadas = new Map<string, number>(); // código → reservas ya creadas
  const delDia = new Map<string, number>(); // `código fecha` → reservas ya creadas ese día
  for (const r of entran) {
    const p = paq(plan, r.codigo!);
    const id = `nuevo:${p.codigo}`;
    const pkg: PackageView = {
      id, classes: p.clases, startsOn: p.startsOn, expiresOn: p.expiresOn, pauses: [], followsId: null, validityDays: p.validityDays,
      balance: p.clases === null ? 0 : p.clases - (usadas.get(p.codigo) ?? 0),
    };
    const usados = { [id]: delDia.get(`${p.codigo} ${r.fecha}`) ?? 0 };
    expect(pickPackage([pkg], r.fecha, usados, foto.reglas)?.id, `T9 con ${r.idAcuity}, ${orden}`).toBe(id);
    usadas.set(p.codigo, (usadas.get(p.codigo) ?? 0) + 1);
    delDia.set(`${p.codigo} ${r.fecha}`, (delDia.get(`${p.codigo} ${r.fecha}`) ?? 0) + 1);
  }
}

/** Lo que T9 cuadrará: en cada paquete de clases, clases = las que entran con su código + R + las que no entraron sin ya_paso. */
function cuadra(plan: Plan) {
  for (const p of plan.paquetes) {
    const suyas = plan.reservas.filter((r) => r.codigo === p.codigo);
    expect(suyas.length, `N de ${p.codigo}`).toBe(p.reservasDesdeCorte);
    if (p.clases === null) continue;
    const entran = suyas.filter((r) => r.entra).length;
    const vuelven = suyas.filter((r) => !r.entra && r.motivo !== 'ya_paso').length;
    expect(p.clases, `clases de ${p.codigo}`).toBe(entran + (p.restantes ?? 0) + vuelven);
  }
}

describe('armarPlan: las reservas de la tarea (paso 2)', () => {
  it('1 · entra en la clase de la misma hora', () => {
    const plan = armar();
    expect(de(plan, 'A-1')).toMatchObject({ entra: true, motivo: null, claseKey: K8, codigo: 'P-1', correo: 'ana@ejemplo.mx', horaLuma: '08:00' });
    expect(paq(plan, 'P-1').clases).toBe(6);
    cuadra(plan);
  });

  it('2 · sin clase a esa hora: sin_clase con las dos más cercanas del día', () => {
    const plan = armar(datos({ reservas: [reserva({ idAcuity: 'A-7', hora: '07:00' })] }));
    expect(de(plan, 'A-7')).toMatchObject({ entra: false, motivo: 'sin_clase', cercanas: ['las 8:00 AM', 'las 9:00 AM'] });
    cuadra(plan);
  });

  it('3 · el mapa de horas la pasa de las 7:00 a las 8:00', () => {
    const plan = armar(datos({
      reservas: [reserva({ idAcuity: 'A-7', hora: '07:00' })],
      decisiones: [GRUPO_D, { caso: 'hora', weekday: 0, de: '07:00', a: '08:00' }],
    }));
    expect(de(plan, 'A-7')).toMatchObject({ entra: true, horaLuma: '08:00', claseKey: K8 });
    expect(de(plan, 'A-7').avisos).toContain('Se pasó de las 7:00 AM a las 8:00 AM por el mapa de horas');
  });

  it('4 · un lugar y dos reservas: entra la que se reservó antes; la otra, llena (su clase sigue en el saldo)', () => {
    const d = datos({
      paquetes: [paquete(), paquete({ codigo: 'P-2', correo: 'bea@ejemplo.mx', nombreDeQuien: 'Bea Prueba' })],
      reservas: [
        reserva({ idAcuity: 'A-1', reservadaEl: '2026-12-20T10:15:00-05:00' }),
        reserva({ idAcuity: 'A-2', correo: 'bea@ejemplo.mx', nombre: 'Bea', telefono: '998 765 4321', codigo: 'P-2', reservadaEl: '2026-12-20T09:00:00-05:00' }),
      ],
    });
    const plan = armar(d, fotoDePrueba({ clases: clasesDePrueba(claseDePrueba(DIA, '08:00', { libres: 1 }), claseDePrueba(DIA, '09:00')) }));
    expect(de(plan, 'A-2').entra).toBe(true);
    expect(de(plan, 'A-1')).toMatchObject({ entra: false, motivo: 'llena', cercanas: ['las 9:00 AM'] });
    cuadra(plan);
  });

  it('5 · Ilimitado: dos el mismo día con ilimitadoPorDia = 1, la segunda regla_del_paquete', () => {
    const d = datos({
      paquetes: [paquete({ producto: 'Ilimitado mensual', restantes: 'ilimitado' })],
      reservas: [
        reserva({ idAcuity: 'A-1', reservadaEl: '2026-12-20T10:00:00-05:00' }),
        reserva({ idAcuity: 'A-2', hora: '09:00', reservadaEl: '2026-12-20T11:00:00-05:00' }),
      ],
    });
    const plan = armar(d);
    expect(de(plan, 'A-1').entra).toBe(true);
    expect(de(plan, 'A-2')).toMatchObject({ entra: false, motivo: 'regla_del_paquete', codigo: 'P-1' });
    expect(paq(plan, 'P-1').clases).toBeNull();
  });

  it('6 · ya tiene lugar en esa clase en LÜMA: ya_tiene_lugar', () => {
    const plan = armar(datos(), fotoDePrueba({
      existentes: new Map([['ana@ejemplo.mx', { id: 's-ana', active: true }]]),
      ocupadas: new Map([['ana@ejemplo.mx', new Set([K8])]]),
    }));
    expect(de(plan, 'A-1')).toMatchObject({ entra: false, motivo: 'ya_tiene_lugar' });
    expect(de(plan, 'A-1').cercanas).toEqual(['las 9:00 AM']);
    cuadra(plan);
  });

  it('7 · la clase ya empezó al aplicar: ya_paso, sin cercanas', () => {
    const plan = armar(datos(), fotoDePrueba({ ahora: studioInstant(DIA, '08:30').toISOString() }));
    expect(de(plan, 'A-1')).toMatchObject({ entra: false, motivo: 'ya_paso', codigo: 'P-1', cercanas: [] });
  });

  it('8 · sin código y sin pago: sin_pago, sin paquete', () => {
    const plan = armar(datos({ reservas: [reserva({ idAcuity: 'A-8', codigo: '' })] }));
    expect(de(plan, 'A-8')).toMatchObject({ entra: false, motivo: 'sin_pago', codigo: null });
  });

  it('9 · con el código de otra (decidido de quien compró): codigo_ajeno, la clase queda en el saldo de P-1', () => {
    const d = datos({
      clientas: [...datosDePrueba().clientas, clienta('bea@ejemplo.mx', 'Bea', '998 765 4321')],
      reservas: [
        datosDePrueba().reservas[0],
        reserva({ idAcuity: 'A-9', correo: 'bea@ejemplo.mx', nombre: 'Bea', telefono: '998 765 4321', hora: '09:00' }),
      ],
      decisiones: [GRUPO_D, { caso: 'codigo', clave: 'P-1', decision: 'de_quien_compro', correo: null }],
    });
    const plan = armar(d);
    expect(de(plan, 'A-9')).toMatchObject({ entra: false, motivo: 'codigo_ajeno', codigo: 'P-1', correo: 'bea@ejemplo.mx' });
    expect(paq(plan, 'P-1')).toMatchObject({ correo: 'ana@ejemplo.mx', clases: 7 });
    cuadra(plan);
  });

  it('10 · la clase está cancelada en LÜMA: sin_clase', () => {
    const plan = armar(datos(), fotoDePrueba({ clases: clasesDePrueba(claseDePrueba(DIA, '08:00', { programada: false }), claseDePrueba(DIA, '09:00')) }));
    expect(de(plan, 'A-1')).toMatchObject({ motivo: 'sin_clase', cercanas: ['las 9:00 AM'] });
  });

  it('11 · otra coach en LÜMA: entra, con aviso', () => {
    const d = datos({ reservas: [reserva({ idAcuity: 'A-1', coach: 'Cami' })] });
    const plan = armar(d, fotoDePrueba({ clases: clasesDePrueba(claseDePrueba(DIA, '08:00', { coach: 'José' })) }));
    expect(de(plan, 'A-1').entra).toBe(true);
    expect(de(plan, 'A-1').avisos).toContain('En Acuity era con Cami; en LÜMA es con José');
  });

  it('12 · la suelta pagada en línea cuya reserva no entra vence a C + 30 (R9)', () => {
    const plan = armar(datos({ paquetes: [], reservas: [reserva({ idAcuity: 'A-12', codigo: '', pagadoEnLineaCents: 25000, hora: '07:00' })] }));
    expect(de(plan, 'A-12')).toMatchObject({ entra: false, motivo: 'sin_clase', codigo: 'suelta:A-12' });
    expect(paq(plan, 'suelta:A-12')).toMatchObject({ clases: 1, expiresOn: '2027-01-29', startsOn: C });
    cuadra(plan);
  });

  it('13 · muestra ya tomada por la cuenta o por su celular: el paquete a fuera, sus reservas regla_del_paquete', () => {
    const d = datos({ paquetes: [paquete({ codigo: 'M-1', producto: 'Clase muestra', restantes: 1 })], reservas: [reserva({ idAcuity: 'A-13', codigo: 'M-1' })] });
    for (const muestras of [
      { correos: new Set(['ana@ejemplo.mx']), celulares: new Set<string>() },
      { correos: new Set<string>(), celulares: new Set(['529981234567']) },
    ]) {
      const plan = armar(d, fotoDePrueba({ muestras }));
      expect(plan.paquetes.map((x) => x.codigo)).not.toContain('M-1');
      expect(plan.fuera).toContainEqual(expect.objectContaining({ codigo: 'M-1', motivo: MUESTRA_TOMADA }));
      expect(de(plan, 'A-13')).toMatchObject({ entra: false, motivo: 'regla_del_paquete', codigo: null });
    }
  });

  it('13b · el celular se compara por sus dígitos tal cual, como la app: sin lada no es el mismo', () => {
    const d = datos({ paquetes: [paquete({ codigo: 'M-1', producto: 'Clase muestra', restantes: 1 })], reservas: [] });
    const plan = armar(d, fotoDePrueba({ muestras: { correos: new Set(), celulares: new Set(['9981234567']) } }));
    expect(plan.paquetes.map((x) => x.codigo)).toEqual(['M-1']);
  });

  it('14 · clasesQueFaltan: de clases_hasta + 1 a la última reserva; null si todo está dentro', () => {
    expect(armar().clasesQueFaltan).toBeNull();
    const d = datos({ reservas: [datosDePrueba().reservas[0], reserva({ idAcuity: 'A-14', fecha: '2027-02-10' })] });
    expect(armar(d, fotoDePrueba({ clasesHasta: '2027-01-02' })).clasesQueFaltan).toEqual({ desde: '2027-01-03', hasta: '2027-02-10' });
    expect(armar(d, fotoDePrueba({ clasesHasta: null })).clasesQueFaltan).toEqual({ desde: C, hasta: '2027-02-10' });
  });
});

/** Un escenario con varias alumnas, paquetes y motivos, para el hash, los conteos y la conservación. */
function escenario(): { d: DatosAcuity; f: FotoBase } {
  const bea = { correo: 'bea@ejemplo.mx', nombre: 'Bea', telefono: '998 765 4321' };
  const cris = { correo: 'cris@ejemplo.mx', nombre: 'Cris', telefono: '998 555 0000' };
  const d = datos({
    clientas: [...datosDePrueba().clientas, clienta(bea.correo, bea.nombre, bea.telefono), clienta(cris.correo, cris.nombre, cris.telefono)],
    paquetes: [
      paquete(), // P-1 de ana, R = 5
      paquete({ codigo: 'P-2', correo: bea.correo, nombreDeQuien: 'Bea Prueba', restantes: 2 }),
      paquete({ codigo: 'P-3', correo: cris.correo, nombreDeQuien: 'Cris Prueba', producto: 'Ilimitado mensual', restantes: 'ilimitado' }),
      paquete({ codigo: 'P-4', correo: cris.correo, nombreDeQuien: 'Cris Prueba', producto: 'Regalo $500' }), // no_se_trae
    ],
    reservas: [
      reserva({ idAcuity: 'B-01', reservadaEl: '2026-12-20T08:00:00-05:00' }), // ana 08:00 entra
      reserva({ idAcuity: 'B-02', hora: '07:00', reservadaEl: '2026-12-20T08:01:00-05:00' }), // ana sin_clase
      reserva({ idAcuity: 'B-03', fecha: '2026-12-30', hora: '08:00', reservadaEl: '2026-12-20T08:02:00-05:00' }), // ana ya_paso
      reserva({ idAcuity: 'B-04', ...bea, codigo: 'P-2', reservadaEl: '2026-12-20T08:03:00-05:00' }), // bea 08:00 entra (último lugar)
      reserva({ idAcuity: 'B-05', ...cris, codigo: 'P-3', reservadaEl: '2026-12-20T08:04:00-05:00' }), // cris 08:00 llena
      reserva({ idAcuity: 'B-06', ...cris, codigo: 'P-3', hora: '09:00', reservadaEl: '2026-12-20T08:05:00-05:00' }), // cris 09:00 entra
      reserva({ idAcuity: 'B-07', ...cris, codigo: 'P-3', hora: '10:00', reservadaEl: '2026-12-20T08:06:00-05:00' }), // cris 10:00 regla
      reserva({ idAcuity: 'B-08', ...bea, codigo: 'P-1', hora: '09:00', reservadaEl: '2026-12-20T08:07:00-05:00' }), // codigo_ajeno
      reserva({ idAcuity: 'B-09', ...cris, codigo: 'P-4', hora: '09:00', reservadaEl: '2026-12-20T08:08:00-05:00' }), // codigo_no_traido
      reserva({ idAcuity: 'B-10', ...bea, codigo: '', hora: '09:00', reservadaEl: '2026-12-20T08:09:00-05:00' }), // sin_pago
      reserva({ idAcuity: 'B-11', ...bea, codigo: 'P-2', hora: '09:00', reservadaEl: '2026-12-20T08:10:00-05:00' }), // ya_tiene_lugar
      reserva({ idAcuity: 'B-12', tipo: 'Privada', hora: '12:00' }), // otras
      reserva({ idAcuity: 'B-13', cancelada: true, hora: '09:00' }), // cancelada: no cuenta
    ],
    decisiones: [GRUPO_D, { caso: 'codigo', clave: 'P-1', decision: 'de_quien_compro', correo: null }],
  });
  const f = fotoDePrueba({
    ahora: studioInstant('2026-12-30', '09:00').toISOString(),
    clases: clasesDePrueba(
      claseDePrueba('2026-12-30', '08:00'),
      claseDePrueba(DIA, '08:00', { libres: 2 }),
      claseDePrueba(DIA, '09:00'),
      claseDePrueba(DIA, '10:00'),
    ),
    existentes: new Map([[bea.correo, { id: 's-bea', active: true }]]),
    ocupadas: new Map([[bea.correo, new Set([key(DIA, '09:00')])]]),
  });
  return { d, f };
}

describe('armarPlan: hash, conteos y pendientes', () => {
  it('el escenario da cada motivo donde se espera, y cuadra', () => {
    const { d, f } = escenario();
    const plan = armar(d, f);
    const motivos = Object.fromEntries(plan.reservas.map((r) => [r.idAcuity, r.entra ? 'entra' : r.motivo]));
    expect(motivos).toEqual({
      'B-01': 'entra', 'B-02': 'sin_clase', 'B-03': 'ya_paso', 'B-04': 'entra', 'B-05': 'llena', 'B-06': 'entra',
      'B-07': 'regla_del_paquete', 'B-08': 'codigo_ajeno', 'B-09': 'codigo_no_traido', 'B-10': 'sin_pago', 'B-11': 'ya_tiene_lugar',
    });
    expect(plan.otras.map((r) => r.idAcuity)).toEqual(['B-12']);
    // P-1: R 5 + N 4 (B-01, B-02, B-03, B-08) − 1 que ya pasó = 8.
    expect(paq(plan, 'P-1')).toMatchObject({ reservasDesdeCorte: 4, yaPaso: 1, clases: 8 });
    expect(paq(plan, 'P-2')).toMatchObject({ reservasDesdeCorte: 2, clases: 4 });
    cuadra(plan);
    comoT9(plan, f);
  });

  it('15 · las filas en otro orden dan el mismo hash', () => {
    const { d, f } = escenario();
    const al = (xs: unknown[]) => [...xs].reverse();
    const d2 = { ...d, clientas: al(d.clientas), paquetes: al(d.paquetes), reservas: al(d.reservas), mapa: al(d.mapa), decisiones: al(d.decisiones) } as DatosAcuity;
    expect(armar(d2, f).hash).toBe(armar(d, f).hash);
    expect(armar(d, f).hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('16 · cambia un vencimiento: otro hash', () => {
    const { d, f } = escenario();
    const d2 = { ...d, paquetes: d.paquetes.map((p) => (p.codigo === 'P-2' ? { ...p, venceEl: '2027-02-15' } : p)) };
    expect(armar(d2, f).hash).not.toBe(armar(d, f).hash);
  });

  it('17 · cambian solo los avisos o las cercanas: el mismo hash', () => {
    const { d, f } = escenario();
    const plan = armar(d, f);
    const { hash, ...resto } = plan;
    const otro = {
      ...resto,
      alumnas: resto.alumnas.map((a) => ({ ...a, avisos: ['otro'] })),
      paquetes: resto.paquetes.map((p) => ({ ...p, avisos: ['otro'] })),
      reservas: resto.reservas.map((r) => ({ ...r, avisos: ['otro'], cercanas: ['las 6:00 PM'] })),
    };
    expect(hashDelPlan(otro)).toBe(hash);
    expect(hashDelPlan({ ...resto, reservas: resto.reservas.map((r) => (r.idAcuity === 'B-05' ? { ...r, motivo: 'sin_clase' as const } : r)) })).not.toBe(hash);
  });

  it('18 · conteos', () => {
    const { d, f } = escenario();
    expect(armar(d, f).conteos).toEqual({
      alumnas_nuevas: 2, alumnas_existentes: 1, paquetes: 3, clases_que_se_dan: 12,
      reservas_entran: 3, reservas_no_entran: 8,
      sin_clase: 1, llena: 1, regla_del_paquete: 1, ya_tiene_lugar: 1, ya_paso: 1, sin_pago: 1,
      codigo_ajeno: 1, codigo_no_traido: 1, cuenta_no_traida: 0,
    });
  });

  it('19 · con pendientes el plan se arma igual', () => {
    const d = datos({
      clientas: [...datosDePrueba().clientas, clienta('ana2@ejemplo.mx', 'Ana', '998 123 4567')],
      paquetes: [paquete(), paquete({ codigo: 'P-2', correo: 'ana2@ejemplo.mx' })],
      reservas: [datosDePrueba().reservas[0], reserva({ idAcuity: 'A-2', correo: 'ana2@ejemplo.mx', codigo: 'P-2', hora: '09:00' })],
    });
    const plan = armar(d);
    expect(plan.pendientes.map((p) => p.tipo)).toContain('par');
    expect(plan.reservas.filter((r) => r.entra)).toHaveLength(2);
  });
});

describe('armarPlan: el Apéndice R', () => {
  it('R7 · las citas que no son de grupo van a otras y no cuentan en N', () => {
    const plan = armar(datos({ reservas: [datosDePrueba().reservas[0], reserva({ idAcuity: 'A-P', tipo: 'Privada' })] }));
    expect(plan.otras.map((r) => r.idAcuity)).toEqual(['A-P']);
    expect(plan.reservas.map((r) => r.idAcuity)).toEqual(['A-1']);
    expect(paq(plan, 'P-1').reservasDesdeCorte).toBe(1);
  });

  it('R7 · sin ningún tipo_grupo, no se arma', () => {
    expect(errores(() => armar(datos({ decisiones: [] })))[0]).toMatch(/tipo_grupo/);
  });

  it('R5 · codigo_no_traido: no_se_trae o fuera de la hoja, con su motivo en el aviso (el vencido ya no: decisión del 2026-12-20)', () => {
    const d = datos({
      paquetes: [paquete({ codigo: 'G-1', producto: 'Regalo $500', venceEl: '2026-12-15' })],
      reservas: [
        reserva({ idAcuity: 'A-G', codigo: 'G-1', hora: '09:00' }),
        reserva({ idAcuity: 'A-9', codigo: 'P-9', fecha: '2027-01-05' }),
      ],
    });
    const plan = armar(d);
    expect(de(plan, 'A-G')).toMatchObject({ motivo: 'codigo_no_traido', codigo: null });
    expect(de(plan, 'A-G').avisos).toContain('El paquete G-1 no se trajo: Es un regalo por monto: se cobra en caja');
    expect(de(plan, 'A-9').avisos).toContain('El paquete P-9 no está en la hoja de saldos');
  });

  it('R5 · cuenta_no_traida: su reserva no entra y su paquete va a fuera', () => {
    const d = datos({ decisiones: [GRUPO_D, { caso: 'cuenta_existente', correo: 'ana@ejemplo.mx', decision: 'no_traer' }] });
    const plan = armar(d, fotoDePrueba({ existentes: new Map([['ana@ejemplo.mx', { id: 's-ana', active: false }]]) }));
    expect(de(plan, 'A-1')).toMatchObject({ entra: false, motivo: 'cuenta_no_traida', codigo: null });
    expect(plan.fuera.map((x) => x.codigo)).toEqual(['P-1']);
    expect(plan.noTraidas.map((x) => x.correo)).toEqual(['ana@ejemplo.mx']);
    expect(plan.alumnas).toEqual([]);
  });

  it('R3 · ya_paso resta de las clases de su paquete, también si la reservó otra con su código', () => {
    const d = datos({
      reservas: [
        reserva({ idAcuity: 'A-1', fecha: C, hora: '08:00' }),
        reserva({ idAcuity: 'A-2', fecha: C, hora: '08:00', correo: 'bea@ejemplo.mx', nombre: 'Bea', telefono: '998 765 4321' }),
        reserva({ idAcuity: 'A-3' }),
      ],
      decisiones: [GRUPO_D, { caso: 'codigo', clave: 'P-1', decision: 'de_quien_compro', correo: null }],
    });
    const plan = armar(d, fotoDePrueba({ ahora: studioInstant(C, '10:00').toISOString() }));
    expect(de(plan, 'A-1').motivo).toBe('ya_paso');
    expect(de(plan, 'A-2').motivo).toBe('ya_paso');
    expect(de(plan, 'A-3').entra).toBe(true);
    expect(paq(plan, 'P-1')).toMatchObject({ reservasDesdeCorte: 3, yaPaso: 2, clases: 6 });
    cuadra(plan);
  });

  it('R13 · la muestra entre filas: dos cuentas nuevas con el mismo celular, o dos muestras de la misma', () => {
    const d1 = datos({
      clientas: [...datosDePrueba().clientas, clienta('ana2@ejemplo.mx', 'Anita', '998 123 4567')],
      paquetes: [
        paquete({ codigo: 'M-1', producto: 'Clase muestra', restantes: 1, compradoEl: '2026-12-01' }),
        paquete({ codigo: 'M-2', producto: 'Clase muestra', restantes: 1, correo: 'ana2@ejemplo.mx', compradoEl: '2026-12-05' }),
      ],
      reservas: [reserva({ idAcuity: 'A-2', codigo: 'M-2', correo: 'ana2@ejemplo.mx' })],
      decisiones: [GRUPO_D, { caso: 'par', clave: 'ana2@ejemplo.mx|ana@ejemplo.mx', decision: 'separadas', queda: null }],
    });
    const p1 = armar(d1);
    expect(p1.paquetes.map((x) => x.codigo)).toEqual(['M-1']);
    expect(p1.fuera).toContainEqual(expect.objectContaining({ codigo: 'M-2', motivo: MUESTRA_TOMADA }));
    expect(de(p1, 'A-2').motivo).toBe('regla_del_paquete');

    const d2 = datos({
      paquetes: [
        paquete({ codigo: 'M-1', producto: 'Clase muestra', restantes: 1, compradoEl: '2026-12-05' }),
        paquete({ codigo: 'M-0', producto: 'Clase muestra', restantes: 1, compradoEl: '2026-12-01' }),
      ],
      reservas: [],
    });
    const p2 = armar(d2);
    expect(p2.paquetes.map((x) => x.codigo)).toEqual(['M-0']);
    expect(p2.fuera.map((x) => x.codigo)).toEqual(['M-1']);
  });

  it('R21 · el Ilimitado cuenta las clases de ese día en LÜMA', () => {
    const d = datos({ paquetes: [paquete({ producto: 'Ilimitado mensual', restantes: 'ilimitado' })] });
    const luma: PackageView = { id: 'lp-1', classes: null, startsOn: '2026-12-15', expiresOn: '2027-02-28', balance: 0, pauses: [], followsId: null, validityDays: 75 };
    const base = { existentes: new Map([['ana@ejemplo.mx', { id: 's-ana', active: true }]]), paquetesLuma: new Map([['ana@ejemplo.mx', [luma]]]) };
    const conClase = armar(d, fotoDePrueba({ ...base, usadasDia: new Map([['ana@ejemplo.mx', new Map([[DIA, { 'lp-1': 1 }]])]]) }));
    expect(de(conClase, 'A-1')).toMatchObject({ entra: false, motivo: 'regla_del_paquete' });
    const sinClase = armar(d, fotoDePrueba(base));
    expect(de(sinClase, 'A-1').entra).toBe(true);
  });

  it('R21 (false, decisión del 2026-12-20) · aunque LÜMA elegiría otro paquete (vence antes), sale del que usó en Acuity', () => {
    expect(EXIGIR_QUE_SE_ELIJA_EL_DEL_CODIGO).toBe(false);
    const d = datos({
      paquetes: [paquete(), paquete({ codigo: 'P-2', venceEl: '2027-01-20' })],
      reservas: [reserva({ idAcuity: 'A-1', codigo: 'P-1' }), reserva({ idAcuity: 'A-2', codigo: 'P-2', hora: '09:00' })],
    });
    const plan = armar(d);
    expect(de(plan, 'A-1')).toMatchObject({ entra: true, motivo: null, codigo: 'P-1' });
    expect(de(plan, 'A-2')).toMatchObject({ entra: true, motivo: null, codigo: 'P-2' });
    cuadra(plan);
    comoT9(plan, fotoDePrueba());
  });

  it('R21 (false) · aunque tenga en LÜMA un paquete de clases que vence antes, sale del de Acuity', () => {
    const lp8: PackageView = { id: 'lp-8', classes: 8, startsOn: '2026-12-15', expiresOn: '2027-01-10', balance: 3, pauses: [], followsId: null, validityDays: 26 };
    const f = fotoDePrueba({ existentes: new Map([['ana@ejemplo.mx', { id: 's-ana', active: true }]]), paquetesLuma: new Map([['ana@ejemplo.mx', [lp8]]]) });
    const plan = armar(datos(), f);
    expect(de(plan, 'A-1')).toMatchObject({ entra: true, codigo: 'P-1' });
    cuadra(plan);
    comoT9(plan, f);
  });

  it('R21 (false) · el tope del Ilimitado sigue contando todos sus paquetes del día, también uno de clases no lo evita', () => {
    // Un Ilimitado del plan y otro en LÜMA ya usado ese día: el del código no le alcanza aunque tenga P-1 de clases.
    const d = datos({
      paquetes: [paquete(), paquete({ codigo: 'I-1', producto: 'Ilimitado mensual', restantes: 'ilimitado' })],
      reservas: [reserva({ idAcuity: 'A-I', codigo: 'I-1', hora: '09:00' })],
    });
    const luma: PackageView = { id: 'lp-1', classes: null, startsOn: '2026-12-15', expiresOn: '2027-02-28', balance: 0, pauses: [], followsId: null, validityDays: 75 };
    const f = fotoDePrueba({
      existentes: new Map([['ana@ejemplo.mx', { id: 's-ana', active: true }]]),
      paquetesLuma: new Map([['ana@ejemplo.mx', [luma]]]),
      usadasDia: new Map([['ana@ejemplo.mx', new Map([[DIA, { 'lp-1': 1 }]])]]),
    });
    expect(de(armar(d, f), 'A-I')).toMatchObject({ entra: false, motivo: 'regla_del_paquete', codigo: 'I-1' });
  });

  it('R24 · un código o una cita ya importados: no se arma, todo junto', () => {
    const lista = errores(() => armar(datos(), fotoDePrueba({
      codigosImportados: new Map([['P-1', '2026-12-29']]),
      idsImportados: new Map([['A-1', '2026-12-29']]),
    })));
    expect(lista).toEqual(['El código P-1 ya se trajo en la corrida del 29 de diciembre', 'La cita A-1 ya se trajo en la corrida del 29 de diciembre']);
  });

  it('R25 · la dueña de una oferta en esa clase entra sin gastar lugar', () => {
    const d = datos({
      paquetes: [paquete(), paquete({ codigo: 'P-2', correo: 'bea@ejemplo.mx', nombreDeQuien: 'Bea Prueba' })],
      reservas: [
        reserva({ idAcuity: 'A-1', reservadaEl: '2026-12-20T09:00:00-05:00' }),
        reserva({ idAcuity: 'A-2', correo: 'bea@ejemplo.mx', nombre: 'Bea', telefono: '998 765 4321', codigo: 'P-2', reservadaEl: '2026-12-20T10:00:00-05:00' }),
        reserva({ idAcuity: 'A-3', correo: 'bea@ejemplo.mx', nombre: 'Bea', telefono: '998 765 4321', codigo: 'P-2', hora: '09:00', reservadaEl: '2026-12-20T11:00:00-05:00' }),
      ],
    });
    const plan = armar(d, fotoDePrueba({
      clases: clasesDePrueba(claseDePrueba(DIA, '08:00', { libres: 1 }), claseDePrueba(DIA, '09:00', { libres: 0 })),
      existentes: new Map([['ana@ejemplo.mx', { id: 's-ana', active: true }], ['bea@ejemplo.mx', { id: 's-bea', active: true }]]),
      apartadas: new Map([[K8, new Map([['s-ana', 'r-3']])], [key(DIA, '09:00'), new Map([['s-bea', 'r-1']])]]),
    }));
    expect(de(plan, 'A-1').entra).toBe(true); // con su oferta, sin gastar el lugar libre
    expect(de(plan, 'A-2').entra).toBe(true); // el lugar libre sigue para ella
    expect(de(plan, 'A-3').entra).toBe(true); // clase llena, pero el lugar es de su oferta
  });

  it('dos correos juntados que reservaron la misma clase: la segunda, ya_tiene_lugar', () => {
    const d = datos({
      clientas: [...datosDePrueba().clientas, clienta('ana2@ejemplo.mx', 'Ana', '998 123 4567')],
      paquetes: [paquete(), paquete({ codigo: 'P-2', correo: 'ana2@ejemplo.mx' })],
      reservas: [
        reserva({ idAcuity: 'A-1', reservadaEl: '2026-12-20T09:00:00-05:00' }),
        reserva({ idAcuity: 'A-2', correo: 'ana2@ejemplo.mx', codigo: 'P-2', reservadaEl: '2026-12-20T10:00:00-05:00' }),
      ],
      decisiones: [GRUPO_D, { caso: 'par', clave: 'ana2@ejemplo.mx|ana@ejemplo.mx', decision: 'juntar', queda: 'ana@ejemplo.mx' }],
    });
    const plan = armar(d);
    expect(de(plan, 'A-2')).toMatchObject({ correo: 'ana@ejemplo.mx', entra: false, motivo: 'ya_tiene_lugar', codigo: 'P-2' });
    cuadra(plan);
  });
});

describe('armarPlan: arreglos de la revisión de T7', () => {
  const ANA_LUMA = { id: 's-ana', email: 'ana@ejemplo.mx', nombreCanonico: 'ana prueba', gmail: '', active: true };
  const conMuestra = (celular: string) => ({ correos: new Set<string>(), celulares: new Set([celular]) });
  const dMuestra = () => datos({ paquetes: [paquete({ codigo: 'M-1', producto: 'Clase muestra', restantes: 1 })], reservas: [reserva({ idAcuity: 'A-M', codigo: 'M-1' })] });
  const existenteConCelular = (phone: string | null, celular: string) =>
    fotoDePrueba({ existentes: new Map([['ana@ejemplo.mx', { id: 's-ana', active: true }]]), parecidas: [{ ...ANA_LUMA, phone }], muestras: conMuestra(celular) });

  it('muestra de una existente: A · el celular de LÜMA coincide con otra cuenta con muestra y el de Acuity no: a fuera', () => {
    const plan = armar(dMuestra(), existenteConCelular('+52 998 000 1111', '529980001111'));
    expect(plan.paquetes.map((x) => x.codigo)).not.toContain('M-1');
    expect(plan.fuera).toContainEqual(expect.objectContaining({ codigo: 'M-1', motivo: MUESTRA_TOMADA }));
    expect(de(plan, 'A-M')).toMatchObject({ entra: false, motivo: 'regla_del_paquete' });
  });

  it('muestra de una existente: B · el de Acuity coincide y el de LÜMA no (ni sin celular en LÜMA): se trae', () => {
    for (const phone of ['+52 998 000 2222', null]) {
      const plan = armar(dMuestra(), existenteConCelular(phone, '529981234567'));
      expect(plan.paquetes.map((x) => x.codigo)).toEqual(['M-1']);
      expect(de(plan, 'A-M').entra).toBe(true);
    }
  });

  it('una nueva: su muestra se compara con el celular de Acuity, que es el que se le escribe', () => {
    const plan = armar(dMuestra(), fotoDePrueba({ muestras: conMuestra('529981234567') }));
    expect(plan.fuera.map((x) => x.codigo)).toEqual(['M-1']);
  });

  it('la cuenta que no trae nada (muestra a fuera sin reservas, o solo sin_pago) no queda en alumnas ni en los conteos', () => {
    for (const reservas of [[], [reserva({ idAcuity: 'A-S', codigo: '' })]]) {
      const d = datos({ paquetes: [paquete({ codigo: 'M-1', producto: 'Clase muestra', restantes: 1 })], reservas });
      const plan = armar(d, fotoDePrueba({ muestras: { correos: new Set(['ana@ejemplo.mx']), celulares: new Set() } }));
      expect(plan.paquetes).toEqual([]);
      expect(plan.alumnas).toEqual([]);
      expect(plan.conteos).toMatchObject({ alumnas_nuevas: 0, alumnas_existentes: 0 });
      if (reservas.length > 0) expect(de(plan, 'A-S')).toMatchObject({ motivo: 'sin_pago', correo: 'ana@ejemplo.mx' });
    }
  });

  it('se queda la que solo tiene una reserva codigo_ajeno o codigo_no_traido (el CHECK pide su cuenta)', () => {
    const bea = { correo: 'bea@ejemplo.mx', nombre: 'Bea', telefono: '998 765 4321' };
    const ajeno = armar(datos({
      clientas: [...datosDePrueba().clientas, clienta('bea@ejemplo.mx', 'Bea', '998 765 4321')],
      reservas: [reserva({ idAcuity: 'A-B', ...bea })],
      decisiones: [GRUPO_D, { caso: 'codigo', clave: 'P-1', decision: 'de_quien_compro', correo: null }],
    }));
    expect(de(ajeno, 'A-B')).toMatchObject({ motivo: 'codigo_ajeno', correo: 'bea@ejemplo.mx' });
    expect(ajeno.alumnas.map((a) => a.correo)).toEqual(['ana@ejemplo.mx', 'bea@ejemplo.mx']);

    const noTraido = armar(datos({ paquetes: [], reservas: [reserva({ idAcuity: 'A-X', codigo: 'X-9' })] }));
    expect(de(noTraido, 'A-X').motivo).toBe('codigo_no_traido');
    expect(noTraido.alumnas.map((a) => a.correo)).toEqual(['ana@ejemplo.mx']);
  });

  it('una cuenta no_traer que usó el código de otra en una clase que ya pasó: ya_paso, y se resta del paquete de la dueña', () => {
    const d = datos({
      clientas: [...datosDePrueba().clientas, clienta('bea@ejemplo.mx', 'Bea', '998 765 4321')],
      reservas: [
        reserva({ idAcuity: 'A-1' }),
        reserva({ idAcuity: 'A-B', fecha: C, hora: '08:00', correo: 'bea@ejemplo.mx', nombre: 'Bea', telefono: '998 765 4321' }),
      ],
      decisiones: [
        GRUPO_D, { caso: 'codigo', clave: 'P-1', decision: 'de_quien_compro', correo: null },
        { caso: 'cuenta_existente', correo: 'bea@ejemplo.mx', decision: 'no_traer' },
      ],
    });
    const ahora = studioInstant(C, '10:00').toISOString();
    const plan = armar(d, fotoDePrueba({ ahora, existentes: new Map([['bea@ejemplo.mx', { id: 's-bea', active: true }]]) }));
    expect(de(plan, 'A-B')).toMatchObject({ entra: false, motivo: 'ya_paso', codigo: 'P-1', correo: 'bea@ejemplo.mx' });
    expect(plan.noTraidas).toEqual([{ correo: 'bea@ejemplo.mx', existente: { id: 's-bea', active: true } }]);
    // R = 5, N = 2, una ya pasó: 5 + 2 − 1 = 6; A-1 entra con una de ellas y quedan 5 de saldo, como en Acuity.
    expect(paq(plan, 'P-1')).toMatchObject({ reservasDesdeCorte: 2, yaPaso: 1, clases: 6 });
    expect(de(plan, 'A-1').entra).toBe(true);
    expect(plan.alumnas.map((a) => a.correo)).toEqual(['ana@ejemplo.mx']);
    cuadra(plan);

    // Sin cuenta en LÜMA no hay a quién anotarla: se queda cuenta_no_traida con su aviso (y la clase vuelve al saldo).
    const sinCuenta = armar(d, fotoDePrueba({ ahora }));
    expect(sinCuenta.noTraidas).toEqual([{ correo: 'bea@ejemplo.mx', existente: null }]);
    expect(de(sinCuenta, 'A-B').motivo).toBe('cuenta_no_traida');
    expect(de(sinCuenta, 'A-B').avisos.join(' ')).toContain('vuelve a su saldo');
    expect(paq(sinCuenta, 'P-1')).toMatchObject({ yaPaso: 0, clases: 7 });
  });
});

describe('armarPlan: un código vencido con reservas desde el corte (decisión del 2026-12-20)', () => {
  const bea = { correo: 'bea@ejemplo.mx', nombre: 'Bea', telefono: '998 765 4321' };
  const ahora = studioInstant(C, '10:00').toISOString();

  it('de clases: N reservas, una ya pasó, una entra y otra llena; su clase queda en el saldo hasta su última reserva', () => {
    const d = datos({
      paquetes: [paquete({ codigo: 'V-1', restantes: 5, venceEl: '2026-12-15' })],
      reservas: [
        reserva({ idAcuity: 'A-Y', codigo: 'V-1', fecha: C, hora: '08:00' }),
        reserva({ idAcuity: 'A-1', codigo: 'V-1', hora: '08:00' }),
        reserva({ idAcuity: 'A-L', codigo: 'V-1', hora: '09:00' }),
      ],
    });
    const f = fotoDePrueba({ ahora, clases: clasesDePrueba(claseDePrueba(DIA, '08:00'), claseDePrueba(DIA, '09:00', { libres: 0 })) });
    const plan = armar(d, f);
    // N = 3 (el R = 5 de Acuity no cuenta: ya había vencido) − 1 que ya pasó = 2: una entra y la de la clase llena vuelve.
    expect(paq(plan, 'V-1')).toMatchObject({ restantes: 0, reservasDesdeCorte: 3, yaPaso: 1, clases: 2, expiresOn: DIA, venceAcuity: '2026-12-15' });
    expect(paq(plan, 'V-1').avisos).toContain('Venció el 15 de diciembre en Acuity; se trae solo para sus 3 reservas desde el corte');
    expect(de(plan, 'A-Y')).toMatchObject({ motivo: 'ya_paso', codigo: 'V-1' });
    expect(de(plan, 'A-1')).toMatchObject({ entra: true, codigo: 'V-1' });
    expect(de(plan, 'A-L')).toMatchObject({ entra: false, motivo: 'llena', codigo: 'V-1' });
    expect(plan.fuera).toEqual([]);
    cuadra(plan);
    comoT9(plan, f);
  });

  it('Ilimitado: solo sus citas (decisión del usuario del 2026-12-20): un paquete de N clases, sin el tope del día del Ilimitado', () => {
    const d = datos({
      paquetes: [paquete({ codigo: 'V-I', producto: 'Ilimitado mensual', restantes: 'ilimitado', venceEl: '2026-12-15' })],
      reservas: [
        reserva({ idAcuity: 'A-1', codigo: 'V-I', reservadaEl: '2026-12-20T09:00:00-05:00' }),
        reserva({ idAcuity: 'A-2', codigo: 'V-I', hora: '09:00', reservadaEl: '2026-12-20T10:00:00-05:00' }),
      ],
    });
    const plan = armar(d);
    // Acuity aceptó las dos del mismo día: son sus dos clases, y entran las dos.
    expect(paq(plan, 'V-I')).toMatchObject({ restantes: 0, clases: 2, nombre: '2 clases', reservasDesdeCorte: 2, expiresOn: DIA });
    expect(de(plan, 'A-1')).toMatchObject({ entra: true, codigo: 'V-I' });
    expect(de(plan, 'A-2')).toMatchObject({ entra: true, codigo: 'V-I' });
    expect(plan.conteos.clases_que_se_dan).toBe(2);
    cuadra(plan);
    comoT9(plan, fotoDePrueba());
    for (const descuenta of [true, false]) expect(saldoEsperado(paq(plan, 'V-I'), plan.reservas, descuenta)).toBe(0);
  });

  it('Ilimitado vencido: una ya pasó, una entra y otra llena vuelve a su saldo; el nombre dice las clases que se le dan', () => {
    const d = datos({
      paquetes: [paquete({ codigo: 'V-I', producto: 'Ilimitado mensual', restantes: 'ilimitado', venceEl: '2026-12-15' })],
      reservas: [
        reserva({ idAcuity: 'A-Y', codigo: 'V-I', fecha: C, hora: '08:00' }),
        reserva({ idAcuity: 'A-1', codigo: 'V-I', hora: '08:00' }),
        reserva({ idAcuity: 'A-L', codigo: 'V-I', hora: '09:00', fecha: '2027-01-05' }),
      ],
    });
    const f = fotoDePrueba({ ahora, clases: clasesDePrueba(claseDePrueba(DIA, '08:00'), claseDePrueba('2027-01-05', '09:00', { libres: 0 })) });
    const plan = armar(d, f);
    // N = 3 − 1 que ya pasó = 2: «2 clases», no «3 clases» (con 2, la alumna vería «de 2 · Paquete 3 clases»).
    expect(paq(plan, 'V-I')).toMatchObject({ restantes: 0, reservasDesdeCorte: 3, yaPaso: 1, clases: 2, nombre: '2 clases', expiresOn: '2027-01-05' });
    expect(de(plan, 'A-Y')).toMatchObject({ motivo: 'ya_paso', codigo: 'V-I' });
    expect(de(plan, 'A-1')).toMatchObject({ entra: true, codigo: 'V-I' });
    expect(de(plan, 'A-L')).toMatchObject({ entra: false, motivo: 'llena', codigo: 'V-I' });
    cuadra(plan);
    comoT9(plan, f);
    // La llena vuelve a su saldo hasta el vencimiento, con las dos fórmulas.
    for (const descuenta of [true, false]) expect(saldoEsperado(paq(plan, 'V-I'), plan.reservas, descuenta), `descuenta ${descuenta}`).toBe(1);
  });

  it('Ilimitado vencido: las de otras con su código van sin paquete, y si todas las suyas ya pasaron no se trae', () => {
    const d = datos({
      clientas: [...datosDePrueba().clientas, clienta(bea.correo, bea.nombre, bea.telefono)],
      paquetes: [paquete({ codigo: 'V-I', producto: 'Ilimitado mensual', restantes: 'ilimitado', venceEl: '2026-12-15' })],
      reservas: [
        reserva({ idAcuity: 'A-1', codigo: 'V-I' }),
        reserva({ idAcuity: 'A-B', ...bea, codigo: 'V-I', hora: '09:00', fecha: '2027-01-05' }),
      ],
      decisiones: [GRUPO_D, { caso: 'codigo', clave: 'V-I', decision: 'de_quien_compro', correo: null }],
    });
    const f = fotoDePrueba({ clases: clasesDePrueba(claseDePrueba(DIA, '08:00'), claseDePrueba('2027-01-05', '09:00')) });
    const plan = armar(d, f);
    expect(paq(plan, 'V-I')).toMatchObject({ correo: 'ana@ejemplo.mx', reservasDesdeCorte: 1, clases: 1, nombre: '1 clase', expiresOn: DIA });
    expect(de(plan, 'A-B')).toMatchObject({
      entra: false, motivo: 'codigo_ajeno', codigo: null, correo: bea.correo,
      avisos: ['Usaba el paquete V-I de ana@ejemplo.mx, que venció el 15 de diciembre en Acuity: la clase no se le da a nadie'],
    });
    cuadra(plan);
    comoT9(plan, f);
    expect(saldoEsperado(paq(plan, 'V-I'), plan.reservas, true)).toBe(0);

    const pasadas = armar(datos({
      paquetes: [paquete({ codigo: 'V-I', producto: 'Ilimitado mensual', restantes: 'ilimitado', venceEl: '2026-12-15' })],
      reservas: [reserva({ idAcuity: 'A-Y', codigo: 'V-I', fecha: C, hora: '08:00' })],
    }), fotoDePrueba({ ahora }));
    expect(pasadas.paquetes).toEqual([]);
    expect(pasadas.fuera).toEqual([
      { codigo: 'V-I', correo: 'ana@ejemplo.mx', producto: 'Ilimitado mensual', restantes: 'ilimitado', motivo: 'Venció el 15 de diciembre en Acuity y sus reservas desde el corte ya pasaron' },
    ]);
    expect(de(pasadas, 'A-Y')).toMatchObject({ motivo: 'ya_paso', codigo: null });
  });

  it('decisión A: la reserva de otra con un código vencido va a la lista sin darle la clase a nadie (ni a la dueña)', () => {
    const d = datos({
      clientas: [...datosDePrueba().clientas, clienta(bea.correo, bea.nombre, bea.telefono)],
      paquetes: [paquete({ codigo: 'V-1', restantes: 3, venceEl: '2026-12-15' })],
      reservas: [
        reserva({ idAcuity: 'A-1', codigo: 'V-1' }),
        reserva({ idAcuity: 'A-B', ...bea, codigo: 'V-1', hora: '09:00', fecha: '2027-01-05' }),
      ],
      decisiones: [GRUPO_D, { caso: 'codigo', clave: 'V-1', decision: 'de_quien_compro', correo: null }],
    });
    const f = fotoDePrueba({ clases: clasesDePrueba(claseDePrueba(DIA, '08:00'), claseDePrueba('2027-01-05', '09:00')) });
    const plan = armar(d, f);
    // N = 1 (solo la de Ana) y vence el día de su reserva, no el de la de Bea.
    expect(paq(plan, 'V-1')).toMatchObject({ correo: 'ana@ejemplo.mx', reservasDesdeCorte: 1, clases: 1, expiresOn: DIA });
    expect(de(plan, 'A-1').entra).toBe(true);
    expect(de(plan, 'A-B')).toMatchObject({
      entra: false, motivo: 'codigo_ajeno', codigo: null, correo: bea.correo,
      avisos: ['Usaba el paquete V-1 de ana@ejemplo.mx, que venció el 15 de diciembre en Acuity: la clase no se le da a nadie'],
    });
    expect(plan.alumnas.map((a) => a.correo)).toEqual(['ana@ejemplo.mx', bea.correo]);
    expect(plan.pendientes).toEqual([]);
    cuadra(plan);
    comoT9(plan, f);
  });

  it('decisión A: la de otra que ya pasó o cuya cuenta no se trae tampoco cuenta en el paquete de la dueña', () => {
    const cris = { correo: 'cris@ejemplo.mx', nombre: 'Cris', telefono: '998 111 2222' };
    const d = datos({
      clientas: [...datosDePrueba().clientas, clienta(bea.correo, bea.nombre, bea.telefono), clienta(cris.correo, cris.nombre, cris.telefono)],
      paquetes: [paquete({ codigo: 'V-1', restantes: 3, venceEl: '2026-12-15' })],
      reservas: [
        reserva({ idAcuity: 'A-1', codigo: 'V-1' }),
        reserva({ idAcuity: 'B-Y', ...bea, codigo: 'V-1', fecha: C, hora: '08:00' }), // ya pasó
        reserva({ idAcuity: 'C-1', ...cris, codigo: 'V-1', hora: '09:00' }), // su cuenta, no_traer
      ],
      decisiones: [
        GRUPO_D, { caso: 'codigo', clave: 'V-1', decision: 'de_quien_compro', correo: null },
        { caso: 'cuenta_existente', correo: cris.correo, decision: 'no_traer' },
      ],
    });
    const f = fotoDePrueba({ ahora, existentes: new Map([[cris.correo, { id: 's-cris', active: true }]]) });
    const plan = armar(d, f);
    expect(paq(plan, 'V-1')).toMatchObject({ reservasDesdeCorte: 1, yaPaso: 0, clases: 1, expiresOn: DIA });
    const aviso = 'Usaba el paquete V-1 de ana@ejemplo.mx, que venció el 15 de diciembre en Acuity: la clase no se le da a nadie';
    expect(de(plan, 'B-Y')).toMatchObject({ motivo: 'ya_paso', codigo: null, avisos: [aviso] });
    expect(de(plan, 'C-1')).toMatchObject({ motivo: 'cuenta_no_traida', codigo: null, avisos: [aviso] });
    cuadra(plan);
    comoT9(plan, f);
  });

  it('decisión A: si su dueña no reserva con él, no se trae y las de otras van a la lista (Su paquete no se trajo)', () => {
    const d = datos({
      clientas: [...datosDePrueba().clientas, clienta(bea.correo, bea.nombre, bea.telefono)],
      paquetes: [paquete({ codigo: 'V-1', restantes: 3, venceEl: '2026-12-15' })],
      reservas: [reserva({ idAcuity: 'A-B', ...bea, codigo: 'V-1' })],
      decisiones: [GRUPO_D, { caso: 'codigo', clave: 'V-1', decision: 'de_quien_compro', correo: null }],
    });
    const plan = armar(d);
    expect(plan.paquetes).toEqual([]);
    const motivo = 'Venció el 15 de diciembre en Acuity y su dueña no reserva con él desde el corte; las reservas de otras con él van a la lista de recepción';
    expect(plan.fuera).toEqual([{ codigo: 'V-1', correo: 'ana@ejemplo.mx', producto: '8 clases', restantes: '3', motivo }]);
    expect(de(plan, 'A-B')).toMatchObject({ entra: false, motivo: 'codigo_no_traido', codigo: null, avisos: [`El paquete V-1 no se trajo: ${motivo}`] });
    expect(plan.alumnas.map((a) => a.correo)).toEqual([bea.correo]);
  });

  it('con todas sus reservas ya pasadas no se trae (sería un paquete vacío y vencido): va a fuera y sus reservas quedan ya_paso sin paquete', () => {
    const d = datos({
      paquetes: [paquete({ codigo: 'V-1', restantes: 5, venceEl: '2026-12-15' })],
      reservas: [
        reserva({ idAcuity: 'A-Y', codigo: 'V-1', fecha: C, hora: '08:00' }),
        reserva({ idAcuity: 'A-Z', codigo: 'V-1', fecha: C, hora: '09:00' }),
      ],
    });
    const f = fotoDePrueba({ ahora });
    const plan = armar(d, f);
    expect(plan.paquetes).toEqual([]);
    expect(plan.fuera).toEqual([
      { codigo: 'V-1', correo: 'ana@ejemplo.mx', producto: '8 clases', restantes: '5', motivo: 'Venció el 15 de diciembre en Acuity y sus reservas desde el corte ya pasaron' },
    ]);
    expect(de(plan, 'A-Y')).toMatchObject({ entra: false, motivo: 'ya_paso', codigo: null });
    expect(de(plan, 'A-Z')).toMatchObject({ entra: false, motivo: 'ya_paso', codigo: null });
    expect(plan.conteos.clases_que_se_dan).toBe(0);
    // Su cuenta se trae igual: T9 anota sus `ya_paso` con su cuenta (el CHECK lo pide).
    expect(plan.alumnas.map((a) => a.correo)).toEqual(['ana@ejemplo.mx']);
    // Con una reserva que no pasó, sí se trae.
    const conUna = armar({ ...d, reservas: [...d.reservas, reserva({ idAcuity: 'A-1', codigo: 'V-1' })] }, f);
    expect(paq(conUna, 'V-1')).toMatchObject({ reservasDesdeCorte: 3, yaPaso: 2, clases: 1 });
  });

  it('sin reservas desde el corte no se trae, y su dueña no queda en alumnas', () => {
    const plan = armar(datos({ paquetes: [paquete({ venceEl: '2026-12-15' })], reservas: [] }));
    expect(plan.paquetes).toEqual([]);
    expect(plan.fuera).toEqual([]);
    expect(plan.alumnas).toEqual([]);
  });
});

describe('armarPlan: cabos de la revisión de 41e400b7', () => {
  it('un pendiente codigo de la primera pasada que la segunda resuelve al juntar las cuentas no queda', () => {
    // Ana compró P-1 y reservó con él desde otro correo suyo (mismo celular). Sin juntar, ese otro correo usaría el código
    // de otra (pendiente codigo en la primera pasada); al juntarlas, es suyo.
    const d = datos({
      clientas: [...datosDePrueba().clientas, clienta('ana2@ejemplo.mx', 'Ana', '998 123 4567')],
      reservas: [reserva({ idAcuity: 'A-2', correo: 'ana2@ejemplo.mx' })],
      decisiones: [GRUPO_D, { caso: 'par', clave: 'ana2@ejemplo.mx|ana@ejemplo.mx', decision: 'juntar', queda: 'ana@ejemplo.mx' }],
    });
    const plan = armar(d);
    expect(plan.pendientes).toEqual([]);
    expect(de(plan, 'A-2')).toMatchObject({ correo: 'ana@ejemplo.mx', entra: true, codigo: 'P-1' });
    expect(plan.alumnas.map((a) => a.correo)).toEqual(['ana@ejemplo.mx']);
    cuadra(plan);
    // Sin la decisión del par, el pendiente codigo sí queda (con el del par).
    const sinPar = armar({ ...d, decisiones: [GRUPO_D] });
    expect(sinPar.pendientes.map((p) => p.tipo).sort()).toEqual(['codigo', 'par']);
  });

  it('al quitar una cuenta vacía se van sus pendientes de cuenta (desactivada, mayúsculas); los de la que se trae, no', () => {
    // La muestra de Ana va a fuera (ya la tomó) y no tiene reservas: su cuenta no trae nada.
    const dMuestra = datos({ paquetes: [paquete({ codigo: 'M-1', producto: 'Clase muestra', restantes: 1 })], reservas: [] });
    const muestras = { correos: new Set(['ana@ejemplo.mx']), celulares: new Set<string>() };
    const desactivada = fotoDePrueba({ muestras, existentes: new Map([['ana@ejemplo.mx', { id: 's-ana', active: false }]]) });
    const mayusculas = fotoDePrueba({
      muestras, existentes: new Map([['ana@ejemplo.mx', { id: 's-ana', active: true }]]),
      parecidas: [{ id: 's-ana', email: 'Ana@Ejemplo.mx', phone: null, nombreCanonico: 'ana prueba', gmail: '', active: true }],
    });
    for (const f of [desactivada, mayusculas]) {
      const plan = armar(dMuestra, f);
      expect(plan.alumnas).toEqual([]);
      expect(plan.pendientes).toEqual([]);
    }
    // Con un paquete que sí se trae, los dos pendientes se quedan.
    expect(armar(datos(), desactivada).pendientes.map((p) => p.tipo)).toEqual(['cuenta_desactivada']);
    expect(armar(datos(), mayusculas).pendientes.map((p) => p.tipo)).toEqual(['correo_en_mayusculas']);
  });

  it('el par de una cuenta vacía se queda: juntarla puede cambiar lo que se trae', () => {
    // Ana2 solo tiene una muestra que va a fuera porque su celular de Acuity ya tomó la muestra; si se junta con Ana (otro
    // celular), la muestra se revisaría con el de Ana y se traería. No se quita ni el par ni su pendiente.
    const d = datos({
      clientas: [...datosDePrueba().clientas, { correo: 'ana2@ejemplo.mx', nombre: 'Ana', apellido: 'Prueba', telefono: '998 000 9999', fila: 50 }],
      paquetes: [paquete(), paquete({ codigo: 'M-2', correo: 'ana2@ejemplo.mx', producto: 'Clase muestra', restantes: 1 })],
    });
    const plan = armar(d, fotoDePrueba({ muestras: { correos: new Set(), celulares: new Set(['529980009999']) } }));
    expect(plan.fuera.map((x) => x.codigo)).toEqual(['M-2']);
    expect(plan.alumnas.map((a) => a.correo)).toEqual(['ana@ejemplo.mx']);
    expect(plan.pares.map((x) => `${x.a}|${x.b}`)).toEqual(['ana2@ejemplo.mx|ana@ejemplo.mx']);
    expect(plan.pendientes.map((p) => p.tipo)).toEqual(['par']);
  });
});

describe('armarPlan: la importada que ya espera en LÜMA', () => {
  const K9 = key(DIA, '09:00');
  const bea = { correo: 'bea@ejemplo.mx', nombre: 'Bea', telefono: '998 765 4321' };
  const existentes = new Map([['ana@ejemplo.mx', { id: 's-ana', active: true }]]);
  const pend = (plan: Plan) => plan.pendientes.filter((p) => p.tipo === 'lista_de_espera');

  it('espera (o tiene oferta) en una clase del plan sin una reserva suya que entre ahí: pendiente para cerrarla a mano', () => {
    const d = datos({
      clientas: [...datosDePrueba().clientas, clienta(bea.correo, bea.nombre, bea.telefono)],
      paquetes: [paquete(), paquete({ codigo: 'P-B', correo: bea.correo })],
      reservas: [
        reserva({ idAcuity: 'A-1', codigo: 'P-1', hora: '08:00' }),
        reserva({ idAcuity: 'A-9', codigo: 'P-1', hora: '09:00', fecha: '2027-01-05' }), // clase llena
        reserva({ idAcuity: 'B-9', ...bea, codigo: 'P-B', hora: '09:00' }),
      ],
    });
    const K5 = key('2027-01-05', '09:00');
    const conEspera = (estados: [string, 'esperando' | 'ofrecida'][]) =>
      fotoDePrueba({
        existentes, enEspera: new Map([['ana@ejemplo.mx', new Map(estados)]]),
        clases: clasesDePrueba(claseDePrueba(DIA, '08:00'), claseDePrueba(DIA, '09:00'), claseDePrueba('2027-01-05', '09:00', { libres: 0 }), claseDePrueba('2027-01-06', '08:00')),
      });

    // En K9 entra la reserva de Bea y Ana espera ahí sin reserva suya; en K5 su reserva de Acuity no entra (llena).
    const plan = armar(d, conEspera([[K9, 'esperando'], [K5, 'ofrecida']]));
    expect(de(plan, 'B-9').entra).toBe(true);
    expect(de(plan, 'A-9')).toMatchObject({ entra: false, motivo: 'llena' });
    expect(pend(plan)).toEqual([
      {
        tipo: 'lista_de_espera', clave: 'ana@ejemplo.mx 2027-01-04 09:00',
        detalle: 'ana@ejemplo.mx espera lugar en la clase del 4 de enero a las 9:00 AM y la importación no le da esa clase: reservarle desde el panel si hay lugar, o que ella salga de la lista desde su app, y volver a correr el seco',
      },
      {
        tipo: 'lista_de_espera', clave: 'ana@ejemplo.mx 2027-01-05 09:00',
        detalle: 'ana@ejemplo.mx tiene una oferta de la lista de espera en la clase del 5 de enero a las 9:00 AM y la importación no le da esa clase: reservarle desde el panel si hay lugar, o que ella salga de la lista desde su app, y volver a correr el seco',
      },
    ]);

    // Donde su reserva entra (T9 cierra su lugar en la fila), o en una clase que el plan no toca: nada.
    expect(pend(armar(d, conEspera([[K8, 'esperando'], [key('2027-01-06', '08:00'), 'esperando']])))).toEqual([]);
  });

  it('en una clase donde solo hay una reserva suya que ya pasó, tampoco', () => {
    const ahora = studioInstant(DIA, '10:00').toISOString();
    const d = datos({ reservas: [reserva({ idAcuity: 'A-1', codigo: 'P-1', hora: '08:00' }), reserva({ idAcuity: 'A-2', codigo: 'P-1', fecha: '2027-01-05' })] });
    const f = fotoDePrueba({
      ahora, existentes, enEspera: new Map([['ana@ejemplo.mx', new Map([[K8, 'esperando' as const]])]]),
      clases: clasesDePrueba(claseDePrueba(DIA, '08:00'), claseDePrueba('2027-01-05', '08:00')),
    });
    const plan = armar(d, f);
    expect(de(plan, 'A-1').motivo).toBe('ya_paso');
    expect(pend(plan)).toEqual([]);
  });
});

describe('armarPlan: descuentaAlReservar ([ABIERTO-4]) llega por sus opciones', () => {
  it('con true, clases = R + N; con false, clases = R, y la vuelta sin alias usa el mismo', () => {
    expect(paq(armar(datos(), fotoDePrueba(), true), 'P-1')).toMatchObject({ restantes: 5, reservasDesdeCorte: 1, clases: 6 });
    expect(paq(armar(datos(), fotoDePrueba(), false), 'P-1')).toMatchObject({ restantes: 5, reservasDesdeCorte: 1, clases: 5 });
    // Con false, R = 0 con reservas va a fuera («revisar con ella»), también en la primera vuelta: su cuenta no queda.
    const sinClases = datos({ paquetes: [paquete({ restantes: 0 })] });
    expect(armar(sinClases, fotoDePrueba(), true).paquetes.map((x) => x.clases)).toEqual([1]);
    const conFalse = armar(sinClases, fotoDePrueba(), false);
    expect(conFalse.paquetes).toEqual([]);
    expect(conFalse.fuera.map((x) => x.motivo)).toEqual(['Le quedan 0 y tiene 1 reserva: revisar con ella']);
  });
});

describe('correosDeLosDatos', () => {
  it('los del export limpios y decididos, los que quedan en un par y los de las decisiones de código, sin repetir', () => {
    const d = datos({
      clientas: [clienta(' ANA@ejemplo.mx ', 'Ana', '')],
      paquetes: [paquete({ correo: '' })],
      reservas: [reserva({ correo: 'Bea@Ejemplo.mx' })],
      decisiones: [
        GRUPO_D,
        { caso: 'correo', clave: 'P-1', correo: 'Dora@ejemplo.mx' },
        { caso: 'par', clave: 'a@ejemplo.mx|b@ejemplo.mx', decision: 'juntar', queda: 'Eva@ejemplo.mx' },
        { caso: 'codigo', clave: 'P-1', decision: 'de_quien_reserva', correo: 'fer@ejemplo.mx' },
      ],
    });
    expect(correosDeLosDatos(d)).toEqual(['ana@ejemplo.mx', 'bea@ejemplo.mx', 'dora@ejemplo.mx', 'eva@ejemplo.mx', 'fer@ejemplo.mx']);
  });
});

it('la foto de omisión es válida: ahora antes del corte', () => {
  expect(Date.parse(AHORA)).toBeLessThan(studioInstant(C, '00:00').getTime());
});

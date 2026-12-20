import { describe, expect, it } from 'vitest';
import { ErrorAcuity } from '@/lib/acuity/errores';
import type { DatosAcuity, Decision, PaqueteAcuity, ReservaAcuity } from '@/lib/acuity/formato';
import { planearPaquetes, vencimientoDeSuelta, type TipoLuma } from '@/lib/acuity/paquetes';
import { datosDePrueba } from './helpers/acuity';

const C = '2026-12-30';
const GRUPO = 'Reformer grupal';

const tipo = (key: string, classes: number | null, validityDays: number, isTrial = false): TipoLuma => ({
  id: `t-${key}`, key, name: classes === null ? 'Ilimitado' : key === 'suelta' ? 'Clase suelta' : `${key} clases`,
  classes, validityDays, isTrial,
});
const TIPOS: TipoLuma[] = [
  tipo('suelta', 1, 30), tipo('8', 8, 30), tipo('12', 12, 45), tipo('16', 16, 60), tipo('ilimitado', null, 30), tipo('muestra', 1, 7, true),
];

const paquete = (c: Partial<PaqueteAcuity> = {}): PaqueteAcuity => ({ ...datosDePrueba().paquetes[0], ...c });
let fila = 10;
const reserva = (c: Partial<ReservaAcuity> = {}): ReservaAcuity => ({
  ...datosDePrueba().reservas[0], idAcuity: `A-${fila}`, fila: fila++, ...c,
});
const MAPA: DatosAcuity['mapa'] = [
  { producto: '8 clases', tipoLuma: '8', nombreEnLuma: '', motivo: '' },
  { producto: 'Ilimitado mensual', tipoLuma: 'ilimitado', nombreEnLuma: '', motivo: '' },
  { producto: 'Regalo $500', tipoLuma: 'no_se_trae', nombreEnLuma: '', motivo: 'Es un regalo por monto: se cobra en caja' },
];

function datos(parcial: Partial<DatosAcuity> = {}): DatosAcuity {
  return datosDePrueba({ mapa: MAPA, ...parcial });
}
const plan = (d: DatosAcuity, alias = new Map<string, string>(), opciones?: { descuentaAlReservar: boolean }) =>
  planearPaquetes(d, alias, TIPOS, C, opciones);
const uno = (r: ReturnType<typeof plan>, codigo = 'P-1') => {
  const p = r.paquetes.find((x) => x.codigo === codigo);
  if (!p) throw new Error(`no se trajo ${codigo}`);
  return p;
};
const correos = (r: ReturnType<typeof plan>) => [...r.conAlgo].sort();
function errores(f: () => unknown): string[] {
  try {
    f();
  } catch (e) {
    expect(e).toBeInstanceOf(ErrorAcuity);
    return (e as ErrorAcuity).lista;
  }
  throw new Error('no lanzó');
}

const P1 = paquete({ restantes: 5, venceEl: '2027-01-20', compradoEl: '2026-12-21' });
const DOS_RESERVAS = [reserva({ fecha: '2027-01-04' }), reserva({ fecha: '2027-01-10' })];

describe('planearPaquetes: la tabla del plan (T5)', () => {
  it('1: R = 5 con 2 reservas desde C da 7 clases, con sus fechas', () => {
    const p = uno(plan(datos({ paquetes: [P1], reservas: DOS_RESERVAS })));
    expect(p).toMatchObject({
      codigo: 'P-1', correo: 'ana@ejemplo.mx', clases: 7, restantes: 5, reservasDesdeCorte: 2, yaPaso: 0,
      startsOn: '2026-12-21', expiresOn: '2027-01-20', validityDays: 30, venceAcuity: '2027-01-20', producto: '8 clases',
    });
    expect(p.tipo.key).toBe('8');
  });

  it('2: si Acuity descuenta al tomar la clase, solo R', () => {
    const p = uno(plan(datos({ paquetes: [P1], reservas: DOS_RESERVAS }), undefined, { descuentaAlReservar: false }));
    expect(p.clases).toBe(5);
    expect(p.reservasDesdeCorte).toBe(2);
  });

  it('3: R = 0 sin reservas no se trae, no va a fuera ni a conAlgo', () => {
    const r = plan(datos({ paquetes: [paquete({ restantes: 0 })], reservas: [] }));
    expect(r.paquetes).toEqual([]);
    expect(r.fuera).toEqual([]);
    expect(r.conAlgo.has('ana@ejemplo.mx')).toBe(false);
  });

  it('4: R = 0 con 1 reserva desde C da 1 clase', () => {
    expect(uno(plan(datos({ paquetes: [paquete({ restantes: 0 })] }))).clases).toBe(1);
  });

  it('5: vencido antes del corte no se trae ni entra a conAlgo', () => {
    const r = plan(datos({ paquetes: [paquete({ venceEl: '2026-12-29' })], reservas: [] }));
    expect(r.paquetes).toEqual([]);
    expect(r.fuera).toEqual([]);
    expect(r.conAlgo.size).toBe(0);
  });

  it('6: vence el día del corte: se trae y vence ese día', () => {
    const p = uno(plan(datos({ paquetes: [paquete({ venceEl: C })], reservas: [] })));
    expect(p.expiresOn).toBe(C);
  });

  it('7: sin vencimiento, C + la vigencia de su tipo, con aviso', () => {
    const p = uno(plan(datos({ paquetes: [paquete({ venceEl: null, compradoEl: '2026-11-01' })] })));
    expect(p.expiresOn).toBe('2027-01-29');
    expect(p.startsOn).toBe('2026-11-01');
    expect(p.validityDays).toBe(89);
    expect(p.avisos).toContain('Sin vencimiento en Acuity: se le dio la vigencia de su tipo desde el corte');
  });

  it('8: sin comprado_el empieza en el corte', () => {
    expect(uno(plan(datos({ paquetes: [paquete({ compradoEl: null })] }))).startsOn).toBe(C);
  });

  it('9: comprado después del corte empieza en el corte, con aviso', () => {
    const p = uno(plan(datos({ paquetes: [paquete({ compradoEl: '2027-01-02' })] })));
    expect(p.startsOn).toBe(C);
    expect(p.avisos).toContain('Se compró el 2 de enero, después del corte: empieza el día del corte');
  });

  it('10: una reserva después del vencimiento lo recorre hasta ella', () => {
    const p = uno(plan(datos({ paquetes: [P1], reservas: [reserva({ fecha: '2027-01-25' })] })));
    expect(p.expiresOn).toBe('2027-01-25');
    expect(p.validityDays).toBe(35);
    expect(p.avisos).toContain('Se recorrió su vencimiento hasta su reserva del 25 de enero');
  });

  it('11: Ilimitado: clases y restantes nulos', () => {
    const p = uno(plan(datos({
      paquetes: [paquete({ producto: 'Ilimitado mensual', restantes: 'ilimitado', venceEl: '2027-01-15' })],
    })));
    expect(p.clases).toBeNull();
    expect(p.restantes).toBeNull();
    expect(p.reservasDesdeCorte).toBe(1);
    expect(p.tipo.key).toBe('ilimitado');
  });

  it('12: no_se_trae va a fuera con su motivo', () => {
    const r = plan(datos({ paquetes: [paquete({ producto: 'Regalo $500', restantes: 3 })], reservas: [] }));
    expect(r.paquetes).toEqual([]);
    expect(r.fuera).toEqual([
      { codigo: 'P-1', correo: 'ana@ejemplo.mx', producto: 'Regalo $500', restantes: '3', motivo: 'Es un regalo por monto: se cobra en caja' },
    ]);
    expect(r.conAlgo.size).toBe(0);
  });

  it('13: un producto que no está en el mapa es un pendiente', () => {
    const r = plan(datos({ paquetes: [paquete({ producto: '10 clases' })], reservas: [] }));
    expect(r.paquetes).toEqual([]);
    expect(r.pendientes).toEqual([
      { tipo: 'producto_sin_mapa', clave: '10 clases', detalle: expect.stringContaining('P-1') },
    ]);
  });

  it('14: un tipo del mapa que no existe en LÜMA es un error', () => {
    const lista = errores(() => plan(datos({ mapa: [{ producto: '8 clases', tipoLuma: '20', nombreEnLuma: '', motivo: '' }] })));
    expect(lista).toEqual(['mapa-paquetes.csv: el tipo 20 no existe en LÜMA (hay: suelta, 8, 12, 16, ilimitado, muestra)']);
  });

  it('15: contador en dos tipos de cita: R tal cual y aviso', () => {
    const p = uno(plan(datos({ paquetes: [paquete({ tipos: ['Reformer mañana', 'Reformer tarde'] })], reservas: [] })));
    expect(p.restantes).toBe(5);
    expect(p.avisos).toContain('Cuenta en dos tipos de cita: revisar que no se duplique');
  });

  it('16: sin código y pagada en línea: su suelta, que vence a C + 30 (R9)', () => {
    const r = plan(datos({ paquetes: [], reservas: [reserva({ idAcuity: 'A-9', codigo: '', pagadoEnLineaCents: 25000, fecha: '2027-01-05' })] }));
    expect(r.paquetes).toHaveLength(1);
    expect(r.paquetes[0]).toMatchObject({
      codigo: 'suelta:A-9', correo: 'ana@ejemplo.mx', restantes: 0, reservasDesdeCorte: 1, clases: 1, yaPaso: 0,
      startsOn: C, expiresOn: '2027-01-29', validityDays: 30, venceAcuity: null,
    });
    expect(r.paquetes[0].tipo.key).toBe('suelta');
    expect(correos(r)).toEqual(['ana@ejemplo.mx']);
  });

  it('17: sin código y sin pago: ningún paquete y no entra a conAlgo (R23)', () => {
    const r = plan(datos({ paquetes: [], reservas: [reserva({ codigo: '', pagada: false, pagadoEnLineaCents: 0 })] }));
    expect(r.paquetes).toEqual([]);
    expect(r.conAlgo.size).toBe(0);
    expect(r.pendientes).toEqual([]);
  });

  it('18: una reserva cancelada no cuenta en N', () => {
    const p = uno(plan(datos({ paquetes: [P1], reservas: [reserva({ cancelada: true }), reserva()] })));
    expect(p.reservasDesdeCorte).toBe(1);
  });

  it('19: una reserva antes del corte no cuenta en N', () => {
    const p = uno(plan(datos({ paquetes: [P1], reservas: [reserva({ fecha: '2026-12-29' }), reserva({ fecha: C })] })));
    expect(p.reservasDesdeCorte).toBe(1);
    expect(p.clases).toBe(6);
  });

  it('20: la reserva de otra persona con P-1 cuenta en N, ella entra a conAlgo y queda el pendiente codigo', () => {
    const r = plan(datos({ paquetes: [P1], reservas: [reserva({ correo: 'bea@ejemplo.mx' })] }));
    const p = uno(r);
    expect(p.correo).toBe('ana@ejemplo.mx');
    expect(p.reservasDesdeCorte).toBe(1);
    expect(p.clases).toBe(6);
    expect(correos(r)).toEqual(['ana@ejemplo.mx', 'bea@ejemplo.mx']);
    expect(r.pendientes).toEqual([{ tipo: 'codigo', clave: 'P-1', detalle: expect.stringContaining('bea@ejemplo.mx') }]);
  });

  it('21: nombre_en_luma vacío toma el nombre del tipo; lleno, el suyo', () => {
    expect(uno(plan(datos())).nombre).toBe('8 clases');
    const mapa = [{ producto: '8 clases', tipoLuma: '8', nombreEnLuma: 'Paquete de 8', motivo: '' }];
    expect(uno(plan(datos({ mapa }))).nombre).toBe('Paquete de 8');
  });
});

describe('planearPaquetes: las reglas de la §16', () => {
  it('R6: sin código y pagada en el estudio también recibe su suelta', () => {
    const r = plan(datos({ paquetes: [], reservas: [reserva({ idAcuity: 'A-7', codigo: '', pagada: true, pagadoEnLineaCents: 0, fecha: '2027-02-10' })] }));
    expect(r.paquetes).toHaveLength(1);
    expect(r.paquetes[0]).toMatchObject({ codigo: 'suelta:A-7', clases: 1, startsOn: C, expiresOn: '2027-02-10' });
  });

  it('R7: solo cuentan las citas de los tipos de grupo', () => {
    const r = plan(datos({
      paquetes: [P1],
      reservas: [reserva(), reserva({ tipo: 'Privada', correo: 'bea@ejemplo.mx' }), reserva({ tipo: 'Privada', codigo: '', pagada: true, correo: 'cris@ejemplo.mx' })],
    }));
    expect(uno(r).reservasDesdeCorte).toBe(1);
    expect(r.paquetes).toHaveLength(1);
    expect(correos(r)).toEqual(['ana@ejemplo.mx']);
    expect(r.pendientes).toEqual([]);
  });

  it('R7: sin ningún tipo de grupo, N es 0 y no hay sueltas', () => {
    const r = plan(datos({ paquetes: [P1], decisiones: [], reservas: [reserva(), reserva({ codigo: '', pagada: true })] }));
    expect(uno(r).reservasDesdeCorte).toBe(0);
    expect(uno(r).clases).toBe(5);
    expect(r.paquetes).toHaveLength(1);
  });

  it('R2: de_quien_reserva con un correo pasa el paquete a quien reserva', () => {
    const decisiones: Decision[] = [
      { caso: 'tipo_grupo', tipo: GRUPO },
      { caso: 'codigo', clave: 'P-1', decision: 'de_quien_reserva', correo: null },
    ];
    const r = plan(datos({ paquetes: [P1], decisiones, reservas: [reserva({ correo: 'bea@ejemplo.mx' }), reserva({ correo: 'bea@ejemplo.mx' })] }));
    const p = uno(r);
    expect(p.correo).toBe('bea@ejemplo.mx');
    expect(p.clases).toBe(7);
    expect(p.avisos).toContain('Lo compró ana@ejemplo.mx; se pasó a quien reserva con él (decisiones.csv)');
    expect(correos(r)).toEqual(['bea@ejemplo.mx']);
    expect(r.pendientes).toEqual([]);
  });

  it('R2: de_quien_reserva con dos correos va al del dato; sin dato, queda pendiente', () => {
    const reservas = [reserva({ correo: 'bea@ejemplo.mx' }), reserva({ correo: 'cris@ejemplo.mx' })];
    const conDato: Decision[] = [{ caso: 'tipo_grupo', tipo: GRUPO }, { caso: 'codigo', clave: 'P-1', decision: 'de_quien_reserva', correo: 'cris@ejemplo.mx' }];
    const r = plan(datos({ paquetes: [P1], decisiones: conDato, reservas }));
    expect(uno(r).correo).toBe('cris@ejemplo.mx');
    expect(uno(r).reservasDesdeCorte).toBe(2);
    expect(correos(r)).toEqual(['bea@ejemplo.mx', 'cris@ejemplo.mx']);
    expect(r.pendientes).toEqual([]);

    const sinDato: Decision[] = [{ caso: 'tipo_grupo', tipo: GRUPO }, { caso: 'codigo', clave: 'P-1', decision: 'de_quien_reserva', correo: null }];
    const s = plan(datos({ paquetes: [P1], decisiones: sinDato, reservas }));
    expect(s.pendientes).toEqual([
      { tipo: 'codigo', clave: 'P-1', detalle: expect.stringMatching(/bea@ejemplo\.mx y cris@ejemplo\.mx.*dato/) },
    ]);
    expect(uno(s).correo).toBe('ana@ejemplo.mx');
  });

  it('R2: de_quien_reserva con un dato que no reserva con ese código queda pendiente', () => {
    const decisiones: Decision[] = [{ caso: 'tipo_grupo', tipo: GRUPO }, { caso: 'codigo', clave: 'P-1', decision: 'de_quien_reserva', correo: 'dani@ejemplo.mx' }];
    const r = plan(datos({ paquetes: [P1], decisiones, reservas: [reserva({ correo: 'bea@ejemplo.mx' })] }));
    expect(r.pendientes).toEqual([{ tipo: 'codigo', clave: 'P-1', detalle: expect.stringContaining('dani@ejemplo.mx') }]);
    expect(uno(r).correo).toBe('ana@ejemplo.mx');
  });

  it('R2: de_quien_compro lo deja con quien compró y la reserva ajena cuenta en N', () => {
    const decisiones: Decision[] = [{ caso: 'tipo_grupo', tipo: GRUPO }, { caso: 'codigo', clave: 'P-1', decision: 'de_quien_compro', correo: null }];
    const r = plan(datos({ paquetes: [P1], decisiones, reservas: [reserva({ correo: 'bea@ejemplo.mx' })] }));
    expect(uno(r)).toMatchObject({ correo: 'ana@ejemplo.mx', reservasDesdeCorte: 1, clases: 6 });
    expect(r.pendientes).toEqual([]);
    expect(correos(r)).toEqual(['ana@ejemplo.mx', 'bea@ejemplo.mx']);
  });

  it('R2: el alias junta los correos: sin pendiente y con el correo que queda', () => {
    const alias = new Map([['ana.vieja@ejemplo.mx', 'ana@ejemplo.mx']]);
    const r = plan(datos({ paquetes: [paquete({ correo: 'ana.vieja@ejemplo.mx' })], reservas: [reserva({ correo: 'ana@ejemplo.mx' })] }), alias);
    expect(uno(r).correo).toBe('ana@ejemplo.mx');
    expect(r.pendientes).toEqual([]);
    expect(correos(r)).toEqual(['ana@ejemplo.mx']);
  });

  it('R12: la cuenta con no_traer: sus paquetes van a fuera y no entra a conAlgo', () => {
    const decisiones: Decision[] = [{ caso: 'tipo_grupo', tipo: GRUPO }, { caso: 'cuenta_existente', correo: 'ana@ejemplo.mx', decision: 'no_traer' }];
    const r = plan(datos({
      paquetes: [P1], decisiones,
      reservas: [reserva(), reserva({ idAcuity: 'A-8', codigo: '', pagada: true })],
    }));
    expect(r.paquetes).toEqual([]);
    expect(r.fuera.map((f) => f.codigo).sort()).toEqual(['P-1', 'suelta:A-8']);
    expect(r.fuera.every((f) => f.motivo.includes('no_traer'))).toBe(true);
    expect(r.conAlgo.size).toBe(0);
  });

  it('R10: sin correo, un pendiente por código y otro por id de cita', () => {
    const r = plan(datos({
      paquetes: [paquete({ correo: '' })],
      reservas: [reserva({ idAcuity: 'A-5', correo: '', codigo: 'P-1' }), reserva({ idAcuity: 'A-6', correo: '', codigo: '', pagadoEnLineaCents: 25000 })],
    }));
    expect(r.paquetes).toEqual([]);
    expect(r.pendientes.map((p) => [p.tipo, p.clave])).toEqual([['sin_correo', 'A-5'], ['sin_correo', 'A-6'], ['sin_correo', 'P-1']]);
    expect(r.conAlgo.size).toBe(0);
  });

  it('una reserva sin correo ni pago no es pendiente (R23: no necesita cuenta)', () => {
    const r = plan(datos({ paquetes: [], reservas: [reserva({ correo: '', codigo: '' })] }));
    expect(r.pendientes).toEqual([]);
  });

  it('un código vencido que solo usa otra desde el corte: pendiente codigo; mientras sea de quien compró, va a fuera (decisión A)', () => {
    const r = plan(datos({ paquetes: [paquete({ venceEl: '2026-12-20' })], reservas: [reserva({ correo: 'bea@ejemplo.mx' })] }));
    expect(r.paquetes).toEqual([]);
    expect(r.fuera).toEqual([
      {
        codigo: 'P-1', correo: 'ana@ejemplo.mx', producto: '8 clases', restantes: '5',
        motivo: 'Venció el 20 de diciembre en Acuity y su dueña no reserva con él desde el corte; las reservas de otras con él van a la lista de recepción',
      },
    ]);
    expect(correos(r)).toEqual(['bea@ejemplo.mx']);
    expect(r.pendientes.map((p) => p.tipo)).toEqual(['codigo']);
    // Pasado a quien reserva, es suyo: se trae para su reserva.
    const decisiones: Decision[] = [{ caso: 'tipo_grupo', tipo: GRUPO }, { caso: 'codigo', clave: 'P-1', decision: 'de_quien_reserva', correo: null }];
    const deBea = plan(datos({ paquetes: [paquete({ venceEl: '2026-12-20' })], reservas: [reserva({ correo: 'bea@ejemplo.mx' })], decisiones }));
    expect(uno(deBea)).toMatchObject({ correo: 'bea@ejemplo.mx', clases: 1, restantes: 0, reservasDesdeCorte: 1 });
    expect(deBea.fuera).toEqual([]);
  });

  it('R5: un código que no está en la hoja: quien reserva con él entra a conAlgo', () => {
    const r = plan(datos({ paquetes: [], reservas: [reserva({ codigo: 'X-9', correo: 'cris@ejemplo.mx' })] }));
    expect(correos(r)).toEqual(['cris@ejemplo.mx']);
  });

  it('sin el tipo suelta en LÜMA, una reserva pagada sin código es un error', () => {
    const lista = errores(() =>
      planearPaquetes(datos({ paquetes: [], reservas: [reserva({ codigo: '', pagada: true })] }), new Map(), TIPOS.filter((t) => t.key !== 'suelta'), C),
    );
    expect(lista).toEqual([expect.stringContaining('suelta')]);
  });

  it('Ilimitado en Acuity con un tipo de clases en LÜMA es un error', () => {
    const lista = errores(() => plan(datos({ paquetes: [paquete({ restantes: 'ilimitado' })] })));
    expect(lista).toEqual([expect.stringContaining('P-1')]);
  });

  it('ordena los paquetes por correo y código', () => {
    const r = plan(datos({
      paquetes: [paquete({ codigo: 'P-3', correo: 'bea@ejemplo.mx' }), paquete({ codigo: 'P-2' }), paquete({ codigo: 'P-1' })],
      reservas: [],
    }));
    expect(r.paquetes.map((p) => `${p.correo} ${p.codigo}`)).toEqual(['ana@ejemplo.mx P-1', 'ana@ejemplo.mx P-2', 'bea@ejemplo.mx P-3']);
  });

  it('el resultado no cambia si se barajan los renglones', () => {
    const d = datos({
      paquetes: [
        P1, paquete({ codigo: 'P-2', correo: 'bea@ejemplo.mx', producto: 'Ilimitado mensual', restantes: 'ilimitado' }),
        paquete({ codigo: 'P-3', producto: 'Regalo $500' }), paquete({ codigo: 'P-4', producto: 'Otro', correo: 'cris@ejemplo.mx' }),
        paquete({ codigo: 'P-5', correo: '' }),
      ],
      reservas: [
        reserva({ fecha: '2027-01-25' }), reserva({ correo: 'cris@ejemplo.mx' }), reserva({ codigo: 'P-2', correo: 'bea@ejemplo.mx' }),
        reserva({ codigo: '', pagada: true, correo: 'dani@ejemplo.mx' }), reserva({ codigo: '', correo: '', pagadoEnLineaCents: 100 }),
        reserva({ codigo: 'X-9', correo: 'eva@ejemplo.mx' }),
      ],
      decisiones: [{ caso: 'tipo_grupo', tipo: GRUPO }, { caso: 'codigo', clave: 'P-2', decision: 'de_quien_compro', correo: null }],
    });
    const barajado: DatosAcuity = {
      ...d, paquetes: [...d.paquetes].reverse(), reservas: [d.reservas[3], d.reservas[0], d.reservas[5], d.reservas[2], d.reservas[4], d.reservas[1]],
      mapa: [...d.mapa].reverse(), decisiones: [...d.decisiones].reverse(),
    };
    const a = plan(d);
    const b = plan(barajado);
    expect({ ...b, conAlgo: correos(b) }).toEqual({ ...a, conAlgo: correos(a) });
    expect([...b.conAlgo]).toEqual([...a.conAlgo]);
  });
});

describe('planearPaquetes: hallazgos de la revisión de T5', () => {
  const conCodigo = (decision: 'de_quien_reserva' | 'de_quien_compro', correo: string | null = null): Decision[] => [
    { caso: 'tipo_grupo', tipo: GRUPO }, { caso: 'codigo', clave: 'P-1', decision, correo },
  ];
  const anaDosBeaUna = () => [reserva(), reserva({ fecha: '2027-01-08' }), reserva({ correo: 'bea@ejemplo.mx' })];

  it('la compradora que reserva con su código cuenta como usuaria: de_quien_reserva sin dato queda pendiente', () => {
    const r = plan(datos({ paquetes: [P1], decisiones: conCodigo('de_quien_reserva'), reservas: anaDosBeaUna() }));
    expect(uno(r).correo).toBe('ana@ejemplo.mx');
    expect(r.pendientes).toEqual([{
      tipo: 'codigo', clave: 'P-1',
      detalle: 'El paquete P-1 lo compró ana@ejemplo.mx y reserva con él; también reserva bea@ejemplo.mx: escribir en dato a quién pasa',
    }]);
  });

  it('sin decisión, el pendiente nombra a la compradora que también reserva', () => {
    const r = plan(datos({ paquetes: [P1], reservas: anaDosBeaUna() }));
    expect(r.pendientes).toEqual([{
      tipo: 'codigo', clave: 'P-1',
      detalle: 'El paquete P-1 lo compró ana@ejemplo.mx y reserva con él; también reserva bea@ejemplo.mx: decidir si es de quien reserva o de quien compró',
    }]);
  });

  it('la compradora que reserva, con dato: va a quien diga el dato', () => {
    const aBea = plan(datos({ paquetes: [P1], decisiones: conCodigo('de_quien_reserva', 'bea@ejemplo.mx'), reservas: anaDosBeaUna() }));
    expect(uno(aBea)).toMatchObject({ correo: 'bea@ejemplo.mx', reservasDesdeCorte: 3, clases: 8 });
    expect(aBea.pendientes).toEqual([]);
    const aAna = plan(datos({ paquetes: [P1], decisiones: conCodigo('de_quien_reserva', 'ana@ejemplo.mx'), reservas: anaDosBeaUna() }));
    expect(uno(aAna).correo).toBe('ana@ejemplo.mx');
    expect(aAna.pendientes).toEqual([]);
  });

  it('el vencimiento se recorre solo con las citas de quien se queda el paquete (un Ilimitado)', () => {
    const ilimitado = paquete({ producto: 'Ilimitado mensual', restantes: 'ilimitado', venceEl: '2027-01-15' });
    const r = plan(datos({
      paquetes: [ilimitado], decisiones: conCodigo('de_quien_compro'),
      reservas: [reserva({ fecha: '2027-01-20' }), reserva({ correo: 'bea@ejemplo.mx', fecha: '2027-02-10' })],
    }));
    expect(uno(r)).toMatchObject({ correo: 'ana@ejemplo.mx', expiresOn: '2027-01-20', clases: null, reservasDesdeCorte: 2 });
    expect(uno(r).avisos).toContain('Se recorrió su vencimiento hasta su reserva del 20 de enero');
  });

  it('una cita ajena después del vencimiento no lo recorre', () => {
    const r = plan(datos({ paquetes: [P1], decisiones: conCodigo('de_quien_compro'), reservas: [reserva({ correo: 'bea@ejemplo.mx', fecha: '2027-01-25' })] }));
    expect(uno(r).expiresOn).toBe('2027-01-20');
    expect(uno(r).avisos.some((a) => a.startsWith('Se recorrió'))).toBe(false);
  });

  it('si Acuity descuenta al tomar la clase, R = 0 con reservas va a fuera para revisarlo', () => {
    const r = plan(datos({ paquetes: [paquete({ restantes: 0 })], reservas: [reserva(), reserva()] }), undefined, { descuentaAlReservar: false });
    expect(r.paquetes).toEqual([]);
    expect(r.fuera).toEqual([
      { codigo: 'P-1', correo: 'ana@ejemplo.mx', producto: '8 clases', restantes: '0', motivo: 'Le quedan 0 y tiene 2 reservas: revisar con ella' },
    ]);
    const una = plan(datos({ paquetes: [paquete({ restantes: 0 })] }), undefined, { descuentaAlReservar: false });
    expect(una.fuera[0].motivo).toBe('Le quedan 0 y tiene 1 reserva: revisar con ella');
  });

  it('el alias junto con no_traer: el paquete del correo viejo va a fuera y nadie entra a conAlgo', () => {
    const alias = new Map([['ana.vieja@ejemplo.mx', 'ana@ejemplo.mx']]);
    const decisiones: Decision[] = [{ caso: 'tipo_grupo', tipo: GRUPO }, { caso: 'cuenta_existente', correo: 'ana@ejemplo.mx', decision: 'no_traer' }];
    const r = plan(datos({ paquetes: [paquete({ correo: 'ana.vieja@ejemplo.mx' })], decisiones, reservas: [reserva({ correo: 'ana.vieja@ejemplo.mx' })] }), alias);
    expect(r.paquetes).toEqual([]);
    expect(r.fuera.map((f) => [f.codigo, f.correo])).toEqual([['P-1', 'ana@ejemplo.mx']]);
    expect(r.conAlgo.size).toBe(0);
  });

  it('el dato de de_quien_reserva con un correo de Acuity que después se junta en otro', () => {
    const reservas = [reserva({ correo: 'b.ea@ejemplo.mx' })];
    const alias = new Map([['b.ea@ejemplo.mx', 'bea@ejemplo.mx']]);
    const conViejo = plan(datos({ paquetes: [P1], decisiones: conCodigo('de_quien_reserva', 'b.ea@ejemplo.mx'), reservas }), alias);
    expect(uno(conViejo).correo).toBe('bea@ejemplo.mx');
    expect(conViejo.pendientes).toEqual([]);
    const conNuevo = plan(datos({ paquetes: [P1], decisiones: conCodigo('de_quien_reserva', 'bea@ejemplo.mx'), reservas }), alias);
    expect(uno(conNuevo).correo).toBe('bea@ejemplo.mx');
    expect(conNuevo.pendientes).toEqual([]);
    // La primera pasada (alias vacío) no truena: queda pendiente y quien reserva entra a conAlgo.
    const previo = plan(datos({ paquetes: [P1], decisiones: conCodigo('de_quien_reserva', 'bea@ejemplo.mx'), reservas }));
    expect(previo.pendientes.map((p) => p.tipo)).toEqual(['codigo']);
    expect(correos(previo)).toEqual(['ana@ejemplo.mx', 'b.ea@ejemplo.mx']);
  });
});

describe('planearPaquetes: un código vencido con reservas desde el corte (decisión del 2026-12-20)', () => {
  const VENCIDO = paquete({ restantes: 5, venceEl: '2026-12-20', compradoEl: '2026-11-20' });

  it('se trae con clases = N (sin su R), vence el día de su última reserva y lleva su aviso', () => {
    const r = plan(datos({ paquetes: [VENCIDO], reservas: DOS_RESERVAS }));
    expect(uno(r)).toMatchObject({
      correo: 'ana@ejemplo.mx', restantes: 0, reservasDesdeCorte: 2, yaPaso: 0, clases: 2,
      startsOn: '2026-11-20', expiresOn: '2027-01-10', validityDays: 51, venceAcuity: '2026-12-20',
    });
    expect(uno(r).avisos).toEqual(['Venció el 20 de diciembre en Acuity; se trae solo para sus 2 reservas desde el corte']);
    expect(r.fuera).toEqual([]);
    expect(correos(r)).toEqual(['ana@ejemplo.mx']);
  });

  it('con una sola reserva, el aviso en singular', () => {
    const r = plan(datos({ paquetes: [VENCIDO], reservas: [reserva({ fecha: '2027-01-04' })] }));
    expect(uno(r)).toMatchObject({ clases: 1, expiresOn: '2027-01-04' });
    expect(uno(r).avisos).toEqual(['Venció el 20 de diciembre en Acuity; se trae solo para su reserva desde el corte']);
  });

  it('Ilimitado: solo sus citas (decisión del usuario del 2026-12-20): un paquete de N clases llamado «N clases», que vence en su última reserva', () => {
    const ilimitado = paquete({ producto: 'Ilimitado mensual', restantes: 'ilimitado', venceEl: '2026-12-28' });
    const r = plan(datos({ paquetes: [ilimitado], reservas: DOS_RESERVAS }));
    expect(uno(r)).toMatchObject({ restantes: 0, clases: 2, reservasDesdeCorte: 2, expiresOn: '2027-01-10', nombre: '2 clases', venceAcuity: '2026-12-28' });
    expect(uno(r).tipo.key).toBe('ilimitado');
    expect(uno(r).avisos).toEqual([
      'Venció el 28 de diciembre en Acuity; se trae solo para sus 2 reservas desde el corte',
      'Era Ilimitado: se trae como paquete de clases, sin el tope por día',
    ]);
    // Con una reserva, en singular; y el nombre del mapa no manda (diría «Ilimitado» con clases).
    const mapa = datos().mapa.map((m) => (m.tipoLuma === 'ilimitado' ? { ...m, nombreEnLuma: 'Ilimitado mensual' } : m));
    const una = plan(datos({ mapa, paquetes: [ilimitado], reservas: [reserva({ fecha: '2027-01-04' })] }));
    expect(uno(una)).toMatchObject({ clases: 1, nombre: '1 clase', expiresOn: '2027-01-04' });
    // Lo mismo si Acuity descuenta al tomar la clase: sigue siendo N.
    expect(uno(plan(datos({ paquetes: [ilimitado], reservas: DOS_RESERVAS }), undefined, { descuentaAlReservar: false }))).toMatchObject({ clases: 2, nombre: '2 clases' });
    // El Ilimitado vigente no cambia.
    const vigente = plan(datos({ paquetes: [{ ...ilimitado, venceEl: '2027-01-15' }], reservas: DOS_RESERVAS }));
    expect(uno(vigente)).toMatchObject({ restantes: null, clases: null, nombre: 'Ilimitado' });
  });

  it('Ilimitado vencido: N y el vencimiento solo con las reservas de su dueña (decisión A)', () => {
    const decisiones: Decision[] = [{ caso: 'tipo_grupo', tipo: GRUPO }, { caso: 'codigo', clave: 'P-1', decision: 'de_quien_compro', correo: null }];
    const r = plan(datos({
      paquetes: [paquete({ producto: 'Ilimitado mensual', restantes: 'ilimitado', venceEl: '2026-12-28' })], decisiones,
      reservas: [reserva({ fecha: '2027-01-04' }), reserva({ fecha: '2027-01-12', correo: 'bea@ejemplo.mx' })],
    }));
    expect(uno(r)).toMatchObject({ correo: 'ana@ejemplo.mx', clases: 1, nombre: '1 clase', reservasDesdeCorte: 1, expiresOn: '2027-01-04' });
    expect(r.pendientes).toEqual([]);
  });

  it('también si Acuity descuenta al tomar la clase (sigue siendo N), y con R = 0', () => {
    expect(uno(plan(datos({ paquetes: [VENCIDO], reservas: DOS_RESERVAS }), undefined, { descuentaAlReservar: false })).clases).toBe(2);
    expect(uno(plan(datos({ paquetes: [paquete({ restantes: 0, venceEl: '2026-12-20' })], reservas: DOS_RESERVAS }))).clases).toBe(2);
  });

  it('N y el vencimiento solo con las reservas de su dueña: las de otras con ese código no cuentan (decisión A)', () => {
    const decisiones: Decision[] = [{ caso: 'tipo_grupo', tipo: GRUPO }, { caso: 'codigo', clave: 'P-1', decision: 'de_quien_compro', correo: null }];
    const r = plan(datos({
      paquetes: [VENCIDO], decisiones,
      reservas: [reserva({ fecha: '2027-01-04' }), reserva({ fecha: '2027-01-12', correo: 'bea@ejemplo.mx' })],
    }));
    expect(uno(r)).toMatchObject({ correo: 'ana@ejemplo.mx', clases: 1, reservasDesdeCorte: 1, expiresOn: '2027-01-04' });
    expect(uno(r).avisos).toEqual(['Venció el 20 de diciembre en Acuity; se trae solo para su reserva desde el corte']);
    expect(r.pendientes).toEqual([]);
    expect(correos(r)).toEqual(['ana@ejemplo.mx', 'bea@ejemplo.mx']);
  });

  it('sin reservas desde el corte (o solo canceladas, de antes del corte o de otro tipo) no se trae', () => {
    for (const reservas of [
      [],
      [reserva({ cancelada: true })],
      [reserva({ fecha: '2026-12-29' })],
      [reserva({ tipo: 'Privada' })],
    ]) {
      const r = plan(datos({ paquetes: [VENCIDO], reservas }));
      expect(r.paquetes).toEqual([]);
      expect(r.fuera).toEqual([]);
    }
  });

  it('con producto no_se_trae va a fuera con el motivo del mapa (sus reservas: codigo_no_traido)', () => {
    const r = plan(datos({ paquetes: [paquete({ producto: 'Regalo $500', venceEl: '2026-12-20' })], reservas: DOS_RESERVAS }));
    expect(r.paquetes).toEqual([]);
    expect(r.fuera).toEqual([expect.objectContaining({ codigo: 'P-1', motivo: 'Es un regalo por monto: se cobra en caja' })]);
  });

  it('el vencido de una cuenta con no_traer va a fuera', () => {
    const decisiones: Decision[] = [{ caso: 'tipo_grupo', tipo: GRUPO }, { caso: 'cuenta_existente', correo: 'ana@ejemplo.mx', decision: 'no_traer' }];
    const r = plan(datos({ paquetes: [VENCIDO], reservas: DOS_RESERVAS, decisiones }));
    expect(r.paquetes).toEqual([]);
    expect(r.fuera.map((x) => x.motivo)).toEqual(['Su cuenta quedó con no_traer en decisiones.csv: atenderla a mano']);
  });
});

describe('vencimientoDeSuelta', () => {
  const suelta = TIPOS[0];
  it('C + su vigencia si la reserva cae antes', () => expect(vencimientoDeSuelta('2027-01-05', C, suelta)).toBe('2027-01-29'));
  it('el día de la reserva si cae después', () => expect(vencimientoDeSuelta('2027-03-01', C, suelta)).toBe('2027-03-01'));
});

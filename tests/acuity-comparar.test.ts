import { describe, expect, it } from 'vitest';
import { compararExports, type Diferencia } from '@/lib/acuity/comparar';
import { aplicarCorreosDecididos } from '@/lib/acuity/cuentas';
import { ErrorAcuity } from '@/lib/acuity/errores';
import type { DatosAcuity, PaqueteAcuity, ReservaAcuity } from '@/lib/acuity/formato';
import { planearPaquetes, type TipoLuma } from '@/lib/acuity/paquetes';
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

type SaldoLuma = Map<string, { correo: string; quedan: number | null }>;

/** Lo que queda en LÜMA tras importar un export, contado aparte: R + N (o R) menos las reservas de su dueña. */
function saldoLuma(d: DatosAcuity, o?: Opciones): SaldoLuma {
  const limpios = aplicarCorreosDecididos(d);
  const { paquetes } = planearPaquetes(limpios, new Map(), TIPOS, C, o);
  const s: SaldoLuma = new Map();
  for (const p of paquetes) {
    const suyas = limpios.reservas.filter(
      (r) => !r.cancelada && r.fecha >= C && r.tipo === 'Reformer grupal' && (r.codigo || `suelta:${r.idAcuity}`) === p.codigo && r.correo === p.correo,
    ).length;
    s.set(p.codigo, { correo: p.correo, quedan: p.clases === null ? null : p.clases - suyas });
  }
  return s;
}

const numero = (texto: string, re: RegExp) => {
  const m = re.exec(texto);
  if (!m) throw new Error(`sin número en «${texto}»`);
  return Number(m[1]);
};

/** Sigue las instrucciones en orden, como recepción en el panel, sobre el saldo de LÜMA. */
function seguir(inicio: SaldoLuma, lista: Diferencia[]): SaldoLuma {
  const s: SaldoLuma = new Map([...inicio].map(([k, v]) => [k, { ...v }]));
  const de = (codigo: string | null) => {
    const p = s.get(codigo ?? '');
    if (!p) throw new Error(`no hay paquete ${codigo}`);
    return p;
  };
  for (const d of lista) {
    switch (d.tipo) {
      case 'paquete_nuevo': s.set(d.codigo!, { correo: d.correo, quedan: numero(d.queHacer, /\((\d+) clases?,/) }); break;
      case 'paquete_cambia_de_duena': de(d.codigo).correo = d.correo; break;
      case 'reserva_cancelada': de(d.codigo).quedan! += 1; break;
      case 'reserva_nueva': {
        if (d.codigo!.startsWith('suelta:')) s.set(d.codigo!, { correo: d.correo, quedan: 1 });
        const p = de(d.codigo);
        expect(p.correo).toBe(d.correo);
        if (p.quedan !== null) {
          expect(p.quedan).toBeGreaterThan(0);
          p.quedan -= 1;
        }
        break;
      }
      case 'restantes': de(d.codigo).quedan = numero(d.queHacer, /que le queden (\d+) clase/); break;
      case 'paquete_quitado': s.delete(d.codigo!); break;
      default: break;
    }
  }
  return s;
}

const sinCeros = (s: SaldoLuma) => new Map([...s].filter(([, v]) => v.quedan !== 0));

/** Compara y comprueba que, siguiendo la lista, cada paquete queda como lo traería el export de después. */
function ciclo(antes: DatosAcuity, despues: DatosAcuity, o?: Opciones): Diferencia[] {
  const lista = comparar(antes, despues, o);
  expect(sinCeros(seguir(saldoLuma(antes, o), lista))).toEqual(sinCeros(saldoLuma(despues, o)));
  return lista;
}

describe('compararExports: siguiendo las instrucciones, el saldo queda como en Acuity', () => {
  it('sin cambios da una lista vacía', () => {
    expect(ciclo(datos(), datos())).toEqual([]);
  });

  it('(a) reserva nueva: Acuity bajó R y LÜMA la reserva', () => {
    const lista = ciclo(datos({ reservas: [] }), datos({ paquetes: [paquete({ restantes: 4 })] }));
    expect(lista).toEqual([
      {
        tipo: 'reserva_nueva', correo: 'ana@ejemplo.mx', codigo: 'P-1', idAcuity: 'A-1', antes: 'no estaba',
        despues: '4 de enero a las 8:00 AM', queHacer: 'Reservarle en el panel la clase del 4 de enero a las 8:00 AM',
      },
    ]);
  });

  it('(b) cancelación a tiempo: Acuity devolvió la clase', () => {
    const lista = ciclo(datos(), datos({ paquetes: [paquete({ restantes: 6 })], reservas: [reserva({ cancelada: true })] }));
    expect(lista.map((d) => d.queHacer)).toEqual(['Cancelarle en el panel la clase del 4 de enero a las 8:00 AM, sin cobrarle']);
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
      },
    ]);
  });

  it('(e) paquete nuevo con reservas: se le da R + N antes de reservarle, con qué paquete si tiene dos', () => {
    const despues = datos({
      paquetes: [paquete(), paquete({ codigo: 'P-2', restantes: 3, venceEl: '2027-01-20' })],
      reservas: [reserva(), reserva({ idAcuity: 'A-2', codigo: 'P-2', fecha: '2027-01-05' })],
    });
    const lista = ciclo(datos(), despues);
    expect(lista.map((d) => d.queHacer)).toEqual([
      'Darle en el panel su paquete «8 clases» (4 clases, vence el 20 de enero)',
      'Reservarle en el panel la clase del 5 de enero a las 8:00 AM, con su paquete «8 clases»',
    ]);
  });

  it('(f) Acuity cambió R sin reservas: que le queden las de ahora', () => {
    const lista = ciclo(datos(), datos({ paquetes: [paquete({ restantes: 4 })] }));
    expect(lista.map((d) => d.queHacer)).toEqual([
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
    // Mismo nombre y celular que ana (datos de omisión): también sale el par para decidir.
    expect(r.pendientes.map((p) => [p.tipo, p.clave])).toEqual([['codigo', 'P-1'], ['par', 'ana@ejemplo.mx|bea@ejemplo.mx']]);
    ciclo(datos(), despues);
  });

  it('(h) cambio de vencimiento', () => {
    const lista = ciclo(datos(), datos({ paquetes: [paquete({ venceEl: '2027-02-15' })] }));
    expect(lista.map((d) => [d.tipo, d.queHacer])).toEqual([
      ['vencimiento', 'Cambiarle el vencimiento a su paquete «8 clases»: del 31 de enero al 15 de febrero'],
    ]);
    const mismoMes = comparar(datos({ paquetes: [paquete({ venceEl: '2027-01-20' })], reservas: [] }), datos({ reservas: [] }));
    expect(mismoMes[0].queHacer).toBe('Cambiarle el vencimiento a su paquete «8 clases»: del 20 al 31 de enero');
  });

  it('una cita nueva se decide como en la importación', () => {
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
      ['bea@ejemplo.mx', 'reserva_nueva', 'Darle una clase suelta y reservarle en el panel la clase del 5 de enero a las 8:00 AM'],
      ['cami@ejemplo.mx', 'reserva_revisar', 'Revisar con ella la clase del 5 de enero a las 8:00 AM: no tiene con qué pagarla (venderle y reservarle en el panel)'],
      ['dani@ejemplo.mx', 'reserva_revisar', 'Atender a mano la clase del 5 de enero a las 8:00 AM: su cuenta no se trajo'],
      ['eva@ejemplo.mx', 'reserva_revisar', 'Revisar con ella la clase del 5 de enero a las 8:00 AM: su reserva usa un paquete que no se trajo (Promoción vieja)'],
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

  it('un paquete que pasa a quien reserva (caso=codigo): pasarlo antes de reservarle', () => {
    const despues = datos({
      paquetes: [paquete({ restantes: 4 })],
      reservas: [reserva({ idAcuity: 'A-5', correo: 'bea@ejemplo.mx' })],
      decisiones: [
        { caso: 'tipo_grupo', tipo: 'Reformer grupal' },
        { caso: 'codigo', clave: 'P-1', decision: 'de_quien_reserva', correo: null },
      ],
    });
    const lista = ciclo(datos({ reservas: [] }), despues);
    expect(lista.map((d) => [d.tipo, d.queHacer])).toEqual([
      ['paquete_cambia_de_duena', 'Pasar el paquete «8 clases» de ana@ejemplo.mx a bea@ejemplo.mx'],
      ['reserva_nueva', 'Reservarle en el panel la clase del 4 de enero a las 8:00 AM'],
    ]);
  });

  it('de o hacia Ilimitado: anular y darle otro', () => {
    const ilimitado = paquete({ producto: 'Ilimitado mensual', restantes: 'ilimitado' });
    const lista = comparar(datos({ paquetes: [ilimitado] }), datos({ paquetes: [paquete({ restantes: 3 })] }));
    expect(lista.map((d) => d.queHacer)).toEqual(['Anular su paquete «Ilimitado mensual» y darle uno de 3 clases, que venza el 31 de enero']);
    const vuelta = comparar(datos({ paquetes: [paquete({ restantes: 3 })] }), datos({ paquetes: [ilimitado] }));
    expect(vuelta.map((d) => d.queHacer)).toEqual(['Anular su paquete «8 clases» y darle uno ilimitado, que venza el 31 de enero']);
  });

  it('paquete_quitado: el código ya no sale; su reserva se cancela y se revisa', () => {
    const lista = comparar(datos(), datos({ paquetes: [] }));
    expect(lista.map((d) => [d.tipo, d.queHacer])).toEqual([
      ['reserva_cancelada', 'Cancelarle en el panel la clase del 4 de enero a las 8:00 AM, sin cobrarle'],
      ['reserva_revisar', 'Revisar con ella la clase del 4 de enero a las 8:00 AM: su reserva usa un paquete que no se trajo (no sale en el export)'],
      ['paquete_quitado', 'Revisar con ella: su paquete «8 clases» ya no sale en Acuity'],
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

  it('el orden no depende del de los renglones', () => {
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
  });
});

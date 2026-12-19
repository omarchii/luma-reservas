import { describe, expect, it } from 'vitest';
import { compararExports } from '@/lib/acuity/comparar';
import { ErrorAcuity } from '@/lib/acuity/errores';
import type { PaqueteAcuity, ReservaAcuity } from '@/lib/acuity/formato';
import { datosDePrueba } from './helpers/acuity';

const CORTE = '2026-12-30';
const SIN_DESCUENTO = { descuentaAlReservar: false };

/** La reserva `A-1` de omisión (2027-01-04 08:00, `P-1`, de `ana@ejemplo.mx`) con lo que cambie. */
function reserva(parcial: Partial<ReservaAcuity> = {}): ReservaAcuity {
  return { ...datosDePrueba().reservas[0], ...parcial };
}

/** El paquete `P-1` de omisión (`8 clases`, 5 restantes, vence el 2027-01-31) con lo que cambie. */
function paquete(parcial: Partial<PaqueteAcuity> = {}): PaqueteAcuity {
  return { ...datosDePrueba().paquetes[0], ...parcial };
}

const tipos = (xs: { tipo: string }[]) => xs.map((d) => d.tipo);

describe('compararExports', () => {
  it('sin cambios da una lista vacía', () => {
    expect(compararExports(datosDePrueba(), datosDePrueba(), CORTE)).toEqual([]);
  });

  describe('restantes: el saldo es R + N con descuento al reservar, y R sin él', () => {
    it('R baja sin reservas nuevas: quitarle la clase', () => {
      const despues = datosDePrueba({ paquetes: [paquete({ restantes: 4 })] });
      expect(compararExports(datosDePrueba(), despues, CORTE)).toEqual([
        {
          tipo: 'restantes', correo: 'ana@ejemplo.mx', codigo: 'P-1', idAcuity: null, antes: '5', despues: '4',
          queHacer: 'Ajustar su paquete en el panel: quitarle 1 clase (en Acuity le quedaban 5 y ahora 4)',
        },
      ]);
    });

    it('R sube sin cancelar nada: darle las clases', () => {
      const despues = datosDePrueba({ paquetes: [paquete({ restantes: 7 })] });
      expect(compararExports(datosDePrueba(), despues, CORTE)[0].queHacer).toBe(
        'Ajustar su paquete en el panel: darle 2 clases (en Acuity le quedaban 5 y ahora 7)',
      );
    });

    it('cancelada sin devolverle la clase en Acuity: cancelar y quitarle 1', () => {
      const despues = datosDePrueba({ reservas: [reserva({ cancelada: true })] });
      const lista = compararExports(datosDePrueba(), despues, CORTE);
      expect(tipos(lista)).toEqual(['restantes', 'reserva_cancelada']);
      expect(lista[0].queHacer).toBe('Ajustar su paquete en el panel: quitarle 1 clase (en Acuity le siguen quedando 5)');
    });

    it('del Ilimitado a clases se dice en palabras', () => {
      const antes = datosDePrueba({ paquetes: [paquete({ restantes: 'ilimitado' })] });
      const despues = datosDePrueba({ paquetes: [paquete({ restantes: 3 })] });
      expect(compararExports(antes, despues, CORTE)[0]).toMatchObject({
        tipo: 'restantes', antes: 'ilimitado', despues: '3',
        queHacer: 'Ajustar su paquete en el panel: dejarle 4 clases (en Acuity era ilimitado y ahora le quedan 3)',
      });
      expect(compararExports(despues, antes, CORTE)[0].queHacer).toBe(
        'Ajustar su paquete en el panel: hacerlo ilimitado (en Acuity le quedaban 3 y ahora es ilimitado)',
      );
    });

    it('sin descuento al reservar, el saldo es R: una reserva nueva también da restantes', () => {
      const antes = datosDePrueba({ reservas: [] });
      const despues = datosDePrueba({ paquetes: [paquete({ restantes: 4 })] });
      expect(tipos(compararExports(antes, despues, CORTE))).toEqual(['reserva_nueva']);
      expect(tipos(compararExports(antes, despues, CORTE, SIN_DESCUENTO))).toEqual(['restantes', 'reserva_nueva']);
    });

    it('sin descuento al reservar, una cancelación sin cambio de R da solo la cancelación', () => {
      const despues = datosDePrueba({ reservas: [reserva({ cancelada: true })] });
      expect(tipos(compararExports(datosDePrueba(), despues, CORTE, SIN_DESCUENTO))).toEqual(['reserva_cancelada']);
    });

    it('un paquete que no se trae no da restantes', () => {
      const mapa = [{ producto: '8 clases', tipoLuma: 'no_se_trae', nombreEnLuma: '', motivo: 'Promoción vieja' }];
      const antes = datosDePrueba({ mapa });
      const despues = datosDePrueba({ mapa, paquetes: [paquete({ restantes: 4 })] });
      expect(compararExports(antes, despues, CORTE)).toEqual([]);
    });
  });

  it('reserva_nueva: una cita desde el corte que antes no estaba (R ya la descontó)', () => {
    const antes = datosDePrueba({ reservas: [] });
    const despues = datosDePrueba({ paquetes: [paquete({ restantes: 4 })] });
    expect(compararExports(antes, despues, CORTE)).toEqual([
      {
        tipo: 'reserva_nueva', correo: 'ana@ejemplo.mx', codigo: 'P-1', idAcuity: 'A-1', antes: 'no estaba',
        despues: '4 de enero a las 8:00 AM',
        queHacer: 'Reservarle en el panel la clase del 4 de enero a las 8:00 AM',
      },
    ]);
  });

  it('reserva_cancelada: la misma cita, cancelada en el segundo export (R la devolvió)', () => {
    const despues = datosDePrueba({ paquetes: [paquete({ restantes: 6 })], reservas: [reserva({ cancelada: true })] });
    expect(compararExports(datosDePrueba(), despues, CORTE)).toEqual([
      {
        tipo: 'reserva_cancelada', correo: 'ana@ejemplo.mx', codigo: 'P-1', idAcuity: 'A-1',
        antes: '4 de enero a las 8:00 AM', despues: 'cancelada',
        queHacer: 'Cancelarle en el panel la clase del 4 de enero a las 8:00 AM, sin cobrarle',
      },
    ]);
  });

  it('reserva_cancelada: la cita ya no viene en el segundo export', () => {
    const despues = datosDePrueba({ paquetes: [paquete({ restantes: 6 })], reservas: [] });
    expect(tipos(compararExports(datosDePrueba(), despues, CORTE))).toEqual(['reserva_cancelada']);
  });

  it('reserva_movida: mismo id_acuity, otra fecha y hora; primero cancelar y luego reservar', () => {
    const despues = datosDePrueba({ reservas: [reserva({ fecha: '2027-01-06', hora: '18:00' })] });
    expect(compararExports(datosDePrueba(), despues, CORTE)).toEqual([
      {
        tipo: 'reserva_movida', correo: 'ana@ejemplo.mx', codigo: 'P-1', idAcuity: 'A-1',
        antes: '4 de enero a las 8:00 AM', despues: '6 de enero a las 6:00 PM',
        queHacer:
          'Cancelarle en el panel la clase del 4 de enero a las 8:00 AM, sin cobrarle. ' +
          'Reservarle en el panel la clase del 6 de enero a las 6:00 PM',
      },
    ]);
  });

  it('reserva_movida: solo cambia la hora', () => {
    const despues = datosDePrueba({ reservas: [reserva({ hora: '09:00' })] });
    expect(tipos(compararExports(datosDePrueba(), despues, CORTE))).toEqual(['reserva_movida']);
  });

  describe('paquete_nuevo', () => {
    it('un código que antes no estaba, con R + N clases', () => {
      const despues = datosDePrueba({
        paquetes: [paquete(), paquete({ codigo: 'P-2', venceEl: '2027-01-20', compradoEl: '2026-12-30' })],
      });
      expect(compararExports(datosDePrueba(), despues, CORTE)).toEqual([
        {
          tipo: 'paquete_nuevo', correo: 'ana@ejemplo.mx', codigo: 'P-2', idAcuity: null, antes: 'no estaba',
          despues: '8 clases', queHacer: 'Darle en el panel su paquete «8 clases» (5 clases, vence el 20 de enero)',
        },
      ]);
    });

    it('sus clases cuentan las reservas desde el corte con su código, solo con descuento al reservar', () => {
      const despues = datosDePrueba({
        paquetes: [paquete(), paquete({ codigo: 'P-2', restantes: 3 })],
        reservas: [reserva(), reserva({ idAcuity: 'A-2', codigo: 'P-2', fecha: '2027-01-05' })],
      });
      const nuevo = (o?: { descuentaAlReservar: boolean }) =>
        compararExports(datosDePrueba(), despues, CORTE, o).find((d) => d.tipo === 'paquete_nuevo')?.queHacer;
      expect(nuevo()).toBe('Darle en el panel su paquete «8 clases» (4 clases, vence el 31 de enero)');
      expect(nuevo(SIN_DESCUENTO)).toBe('Darle en el panel su paquete «8 clases» (3 clases, vence el 31 de enero)');
    });

    it('una clase, Ilimitado y sin vencimiento', () => {
      const mapa = [
        { producto: '8 clases', tipoLuma: '8', nombreEnLuma: '', motivo: '' },
        { producto: 'Clase suelta', tipoLuma: 'suelta', nombreEnLuma: '', motivo: '' },
        { producto: 'Ilimitado', tipoLuma: 'ilimitado', nombreEnLuma: '', motivo: '' },
      ];
      const despues = datosDePrueba({
        mapa,
        paquetes: [
          paquete(),
          paquete({ codigo: 'P-2', producto: 'Clase suelta', restantes: 1, venceEl: null }),
          paquete({ codigo: 'P-3', producto: 'Ilimitado', restantes: 'ilimitado', venceEl: '2027-01-29' }),
        ],
      });
      expect(compararExports(datosDePrueba({ mapa }), despues, CORTE).map((d) => d.queHacer)).toEqual([
        'Darle en el panel su paquete «Clase suelta» (1 clase, sin vencimiento)',
        'Darle en el panel su paquete «Ilimitado» (ilimitado, vence el 29 de enero)',
      ]);
    });

    it('no sale si no se trae: no_se_trae, vencido antes del corte o sin nada que dar', () => {
      const mapa = [
        { producto: '8 clases', tipoLuma: '8', nombreEnLuma: '', motivo: '' },
        { producto: 'Promo', tipoLuma: 'no_se_trae', nombreEnLuma: '', motivo: 'Promoción vieja' },
      ];
      const despues = datosDePrueba({
        mapa,
        paquetes: [
          paquete(),
          paquete({ codigo: 'P-2', producto: 'Promo' }),
          paquete({ codigo: 'P-3', venceEl: '2026-12-29' }),
          paquete({ codigo: 'P-4', restantes: 0 }),
        ],
      });
      expect(compararExports(datosDePrueba({ mapa }), despues, CORTE)).toEqual([]);
    });

    it('con 0 restantes pero una reserva desde el corte sí se trae (con descuento al reservar)', () => {
      const despues = datosDePrueba({
        paquetes: [paquete(), paquete({ codigo: 'P-4', restantes: 0 })],
        reservas: [reserva(), reserva({ idAcuity: 'A-4', codigo: 'P-4', fecha: '2027-01-05' })],
      });
      const lista = compararExports(datosDePrueba(), despues, CORTE).filter((d) => d.tipo === 'paquete_nuevo');
      expect(lista.map((d) => d.queHacer)).toEqual(['Darle en el panel su paquete «8 clases» (1 clase, vence el 31 de enero)']);
      expect(compararExports(datosDePrueba(), despues, CORTE, SIN_DESCUENTO).filter((d) => d.tipo === 'paquete_nuevo')).toEqual([]);
    });
  });

  it('paquete_quitado: un código que estaba y ya no viene', () => {
    const despues = datosDePrueba({ paquetes: [] });
    expect(compararExports(datosDePrueba(), despues, CORTE)).toEqual([
      {
        tipo: 'paquete_quitado', correo: 'ana@ejemplo.mx', codigo: 'P-1', idAcuity: null, antes: '8 clases',
        despues: 'ya no sale', queHacer: 'Revisar con ella: su paquete «8 clases» ya no sale en Acuity',
      },
    ]);
  });

  it('las reservas antes del corte no cuentan', () => {
    const previa = reserva({ idAcuity: 'A-0', fecha: '2026-12-29', hora: '18:00' });
    const antes = datosDePrueba({ reservas: [previa, reserva()] });
    const despues = datosDePrueba({
      reservas: [{ ...previa, cancelada: true }, reserva(), reserva({ idAcuity: 'A-9', fecha: '2026-12-28' })],
    });
    expect(compararExports(antes, despues, CORTE)).toEqual([]);
  });

  it('una cita que pasa de antes del corte a después es nueva, y al revés, cancelada; el saldo se corrige', () => {
    const despues = datosDePrueba({ reservas: [reserva({ fecha: '2026-12-29' })] });
    const ida = compararExports(datosDePrueba(), despues, CORTE);
    expect(tipos(ida)).toEqual(['restantes', 'reserva_cancelada']);
    expect(ida[0].queHacer).toContain('quitarle 1 clase');
    const vuelta = compararExports(despues, datosDePrueba(), CORTE);
    expect(tipos(vuelta)).toEqual(['restantes', 'reserva_nueva']);
    expect(vuelta[0].queHacer).toContain('darle 1 clase');
  });

  it('solo cuentan las citas de los tipos de grupo (R7)', () => {
    const privada = reserva({ idAcuity: 'A-7', tipo: 'Privada', fecha: '2027-01-05' });
    const despues = datosDePrueba({ reservas: [reserva(), privada] });
    expect(compararExports(datosDePrueba(), despues, CORTE)).toEqual([]);
  });

  it('sin ningún tipo de grupo en el export de después, se niega', () => {
    const despues = datosDePrueba({ decisiones: [] });
    expect(() => compararExports(datosDePrueba(), despues, CORTE)).toThrow(ErrorAcuity);
    expect(compararExports(datosDePrueba({ decisiones: [] }), datosDePrueba(), CORTE)).toEqual([]);
  });

  it('los correos se comparan limpios: espacios fuera y minúsculas', () => {
    const despues = datosDePrueba({
      paquetes: [paquete({ correo: '  ANA@Ejemplo.MX ' })],
      reservas: [reserva({ correo: ' Ana@EJEMPLO.mx' })],
    });
    expect(compararExports(datosDePrueba(), despues, CORTE)).toEqual([]);
    const otro = datosDePrueba({
      paquetes: [paquete({ restantes: 4 })],
      reservas: [reserva(), reserva({ idAcuity: 'A-2', correo: ' Bea@Ejemplo.MX ', fecha: '2027-01-05' })],
    });
    expect(compararExports(datosDePrueba(), otro, CORTE)[0].correo).toBe('bea@ejemplo.mx');
  });

  it('aplica las decisiones caso=correo de cada export (R10)', () => {
    const despues = datosDePrueba({
      paquetes: [paquete({ restantes: 4 })],
      reservas: [reserva(), reserva({ idAcuity: 'A-2', correo: '', fecha: '2027-01-05' })],
      decisiones: [{ caso: 'tipo_grupo', tipo: 'Reformer grupal' }, { caso: 'correo', clave: 'A-2', correo: ' Bea@Ejemplo.MX' }],
    });
    expect(compararExports(datosDePrueba(), despues, CORTE).map((d) => d.correo)).toEqual(['bea@ejemplo.mx']);
  });

  it('el orden es por correo, luego fecha y hora, sin importar el orden de los renglones', () => {
    const antes = datosDePrueba({ reservas: [], paquetes: [] });
    const filas = [
      reserva({ idAcuity: 'B-2', correo: 'bea@ejemplo.mx', codigo: 'P-9', fecha: '2027-01-05', hora: '08:00' }),
      reserva({ idAcuity: 'A-3', fecha: '2027-01-06', hora: '08:00' }),
      reserva({ idAcuity: 'B-1', correo: 'bea@ejemplo.mx', codigo: 'P-9', fecha: '2027-01-04', hora: '18:00' }),
      reserva({ idAcuity: 'A-2', fecha: '2027-01-04', hora: '09:00' }),
      reserva({ idAcuity: 'A-1', fecha: '2027-01-04', hora: '08:00' }),
    ];
    const paquetes = [paquete({ codigo: 'P-9', correo: 'bea@ejemplo.mx' }), paquete()];
    const esperado = ['P-1', 'A-1', 'A-2', 'A-3', 'P-9', 'B-1', 'B-2'];
    const clave = (d: { idAcuity: string | null; codigo: string | null }) => d.idAcuity ?? d.codigo;
    expect(compararExports(antes, datosDePrueba({ reservas: filas, paquetes }), CORTE).map(clave)).toEqual(esperado);
    const alReves = datosDePrueba({ reservas: [...filas].reverse(), paquetes: [...paquetes].reverse() });
    expect(compararExports(antes, alReves, CORTE).map(clave)).toEqual(esperado);
  });
});

import { describe, expect, it } from 'vitest';
import { compararExports } from '@/lib/acuity/comparar';
import type { PaqueteAcuity, ReservaAcuity } from '@/lib/acuity/formato';
import { datosDePrueba } from './helpers/acuity';

const CORTE = '2026-12-30';

/** La reserva `A-1` de omisión (2027-01-04 08:00, `P-1`, de `ana@ejemplo.mx`) con lo que cambie. */
function reserva(parcial: Partial<ReservaAcuity> = {}): ReservaAcuity {
  return { ...datosDePrueba().reservas[0], ...parcial };
}

/** El paquete `P-1` de omisión (`8 clases`, 5 restantes, vence el 2027-01-31) con lo que cambie. */
function paquete(parcial: Partial<PaqueteAcuity> = {}): PaqueteAcuity {
  return { ...datosDePrueba().paquetes[0], ...parcial };
}

describe('compararExports', () => {
  it('sin cambios da una lista vacía', () => {
    expect(compararExports(datosDePrueba(), datosDePrueba(), CORTE)).toEqual([]);
  });

  it('restantes: el código bajó de 5 a 4', () => {
    const despues = datosDePrueba({ paquetes: [paquete({ restantes: 4 })] });
    expect(compararExports(datosDePrueba(), despues, CORTE)).toEqual([
      {
        tipo: 'restantes', correo: 'ana@ejemplo.mx', codigo: 'P-1', idAcuity: null, antes: '5', despues: '4',
        queHacer: 'Ajustar su paquete en el panel: Acuity dice 4 y se trajeron 5',
      },
    ]);
  });

  it('restantes: el Ilimitado se dice en palabras', () => {
    const antes = datosDePrueba({ paquetes: [paquete({ restantes: 'ilimitado' })] });
    const despues = datosDePrueba({ paquetes: [paquete({ restantes: 3 })] });
    expect(compararExports(antes, despues, CORTE)[0].queHacer).toBe(
      'Ajustar su paquete en el panel: Acuity dice 3 y se trajeron ilimitado',
    );
  });

  it('reserva_nueva: una cita desde el corte que antes no estaba', () => {
    const antes = datosDePrueba({ reservas: [] });
    expect(compararExports(antes, datosDePrueba(), CORTE)).toEqual([
      {
        tipo: 'reserva_nueva', correo: 'ana@ejemplo.mx', codigo: 'P-1', idAcuity: 'A-1', antes: 'no estaba',
        despues: '4 de enero a las 8:00 AM',
        queHacer: 'Reservarle en el panel la clase del 4 de enero a las 8:00 AM',
      },
    ]);
  });

  it('reserva_cancelada: la misma cita, cancelada en el segundo export', () => {
    const despues = datosDePrueba({ reservas: [reserva({ cancelada: true })] });
    expect(compararExports(datosDePrueba(), despues, CORTE)).toEqual([
      {
        tipo: 'reserva_cancelada', correo: 'ana@ejemplo.mx', codigo: 'P-1', idAcuity: 'A-1',
        antes: '4 de enero a las 8:00 AM', despues: 'cancelada',
        queHacer: 'Cancelarle en el panel la clase del 4 de enero a las 8:00 AM, sin cobrarle',
      },
    ]);
  });

  it('reserva_cancelada: la cita ya no viene en el segundo export', () => {
    const despues = datosDePrueba({ reservas: [] });
    expect(compararExports(datosDePrueba(), despues, CORTE).map((d) => d.tipo)).toEqual(['reserva_cancelada']);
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
    expect(compararExports(datosDePrueba(), despues, CORTE).map((d) => d.tipo)).toEqual(['reserva_movida']);
  });

  it('paquete_nuevo: un código que antes no estaba', () => {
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

  it('paquete_nuevo: una clase, Ilimitado y sin vencimiento', () => {
    const despues = datosDePrueba({
      paquetes: [
        paquete(),
        paquete({ codigo: 'P-2', producto: 'Clase suelta', restantes: 1, venceEl: null }),
        paquete({ codigo: 'P-3', producto: 'Ilimitado', restantes: 'ilimitado', venceEl: '2027-01-29' }),
      ],
    });
    expect(compararExports(datosDePrueba(), despues, CORTE).map((d) => d.queHacer)).toEqual([
      'Darle en el panel su paquete «Clase suelta» (1 clase, sin vencimiento)',
      'Darle en el panel su paquete «Ilimitado» (ilimitado, vence el 29 de enero)',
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

  it('una cita que pasa de antes del corte a después es nueva, y al revés, cancelada', () => {
    const despues = datosDePrueba({ reservas: [reserva({ fecha: '2026-12-29' })] });
    expect(compararExports(datosDePrueba(), despues, CORTE).map((d) => d.tipo)).toEqual(['reserva_cancelada']);
    expect(compararExports(despues, datosDePrueba(), CORTE).map((d) => d.tipo)).toEqual(['reserva_nueva']);
  });

  it('solo cuentan las citas de los tipos de grupo (R7)', () => {
    const privada = reserva({ idAcuity: 'A-7', tipo: 'Privada', fecha: '2027-01-05' });
    const despues = datosDePrueba({ reservas: [reserva(), privada] });
    expect(compararExports(datosDePrueba(), despues, CORTE)).toEqual([]);
  });

  it('sin ningún tipo de grupo en los dos exports, compara todas las citas', () => {
    const privada = reserva({ idAcuity: 'A-7', tipo: 'Privada', fecha: '2027-01-05' });
    const antes = datosDePrueba({ decisiones: [] });
    const despues = datosDePrueba({ reservas: [reserva(), privada], decisiones: [] });
    expect(compararExports(antes, despues, CORTE).map((d) => d.idAcuity)).toEqual(['A-7']);
  });

  it('los correos se comparan limpios: espacios fuera y minúsculas', () => {
    const despues = datosDePrueba({
      paquetes: [paquete({ correo: '  ANA@Ejemplo.MX ' })],
      reservas: [reserva({ correo: ' Ana@EJEMPLO.mx' })],
    });
    expect(compararExports(datosDePrueba(), despues, CORTE)).toEqual([]);
    const otro = datosDePrueba({ reservas: [reserva(), reserva({ idAcuity: 'A-2', correo: ' Bea@Ejemplo.MX ' })] });
    expect(compararExports(datosDePrueba(), otro, CORTE)[0].correo).toBe('bea@ejemplo.mx');
  });

  it('el orden es por correo, luego fecha y hora, sin importar el orden de los renglones', () => {
    const antes = datosDePrueba({ reservas: [], paquetes: [] });
    const filas = [
      reserva({ idAcuity: 'B-2', correo: 'bea@ejemplo.mx', fecha: '2027-01-05', hora: '08:00' }),
      reserva({ idAcuity: 'A-3', fecha: '2027-01-06', hora: '08:00' }),
      reserva({ idAcuity: 'B-1', correo: 'bea@ejemplo.mx', fecha: '2027-01-04', hora: '18:00' }),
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

import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { VERSION_DATOS, leerDatosAviso, type DatosAviso } from '@/lib/avisos/datos';

const clase = { inicio: '2026-12-16T14:00:00.000Z', coach: { nombre: 'Lía Sol', fotoId: randomUUID() } };

describe('los datos de un aviso para su correo (spec §11.3)', () => {
  it.each<DatosAviso>([
    { v: VERSION_DATOS, tipo: 'recordatorio', clase, reformer: 3 },
    { v: VERSION_DATOS, tipo: 'clase_movida', clase, antes: '2026-12-16T13:00:00.000Z', reformer: 2 },
    { v: VERSION_DATOS, tipo: 'clase_cancelada', clase, tarde: false, ilimitado: false, mensaje: 'Se fue la luz.' },
    { v: VERSION_DATOS, tipo: 'clase_cancelada', clase: { ...clase, coach: { nombre: 'Lía Sol', fotoId: null } }, tarde: true, ilimitado: true, mensaje: null },
    { v: VERSION_DATOS, tipo: 'reserva_cancelada', clase, version: 'equipo', tarde: true, ilimitado: false, tardeGasta: true },
    { v: VERSION_DATOS, tipo: 'reserva_cancelada', clase, version: 'sin_lugar', tarde: false, ilimitado: true, tardeGasta: false },
  ])('lee los de %#, tal cual, también después de pasar por JSON (jsonb)', (d) => {
    expect(leerDatosAviso(d)).toEqual(d);
    expect(leerDatosAviso(JSON.parse(JSON.stringify(d)))).toEqual(d);
  });

  it('sin datos (avisos de antes del despliegue) o con algo que no es suyo: null', () => {
    for (const x of [null, undefined, 1, 'texto', [], {}, { v: VERSION_DATOS }, { v: VERSION_DATOS, tipo: 'meta', clase }]) {
      expect(leerDatosAviso(x)).toBeNull();
    }
  });

  it('otra versión no se lee: el correo sale con la versión sencilla', () => {
    expect(leerDatosAviso({ v: 2, tipo: 'recordatorio', clase, reformer: 3 })).toBeNull();
    expect(leerDatosAviso({ v: 0, tipo: 'recordatorio', clase, reformer: 3 })).toBeNull();
  });

  it('un dato mal puesto lo invalida entero', () => {
    expect(leerDatosAviso({ v: VERSION_DATOS, tipo: 'recordatorio', clase: { ...clase, inicio: 'mañana' }, reformer: 3 })).toBeNull();
    expect(leerDatosAviso({ v: VERSION_DATOS, tipo: 'recordatorio', clase, reformer: 0 })).toBeNull();
    // El id de la foto va en una dirección (/correo/coach/<id>.jpg): solo un uuid.
    expect(leerDatosAviso({ v: VERSION_DATOS, tipo: 'recordatorio', clase: { ...clase, coach: { nombre: 'Lía', fotoId: '../x' } }, reformer: 3 })).toBeNull();
    expect(leerDatosAviso({ v: VERSION_DATOS, tipo: 'reserva_cancelada', clase, version: 'otra', tarde: false, ilimitado: false, tardeGasta: false })).toBeNull();
    expect(leerDatosAviso({ v: VERSION_DATOS, tipo: 'clase_cancelada', clase, tarde: 'no', ilimitado: false, mensaje: null })).toBeNull();
  });

  it('el id de la foto se lee como la dirección lo acepta (isUuid): uno fuera de RFC no rompe los datos', () => {
    const fotoId = '00000000-0000-0000-0000-000000000001';
    const datos = leerDatosAviso({ v: VERSION_DATOS, tipo: 'recordatorio', clase: { ...clase, coach: { nombre: 'Lía', fotoId } }, reformer: 3 });
    expect(datos).not.toBeNull();
    expect(datos!.clase.coach.fotoId).toBe(fotoId);
  });
});

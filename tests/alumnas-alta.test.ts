import { afterEach, describe, expect, it, vi } from 'vitest';
import { assertBookable } from '@/lib/booking/book';
import { DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { ALTA_REPETIDA, datosSchema } from '@/lib/equipo/alumna-datos';
import type { PaqueteParaVender } from '@/lib/equipo/para-vender';
import { VENTA_REPETIDA, paqueteSchema } from '@/lib/equipo/ventas';
import { GENERIC_ERROR } from '@/lib/messages';
import {
  ALTA_YA_QUEDO, altaParaMandar, campoDelError, cerroLaReserva, correoEsDe, DATOS_VACIOS, datosCompletos, datosParaEnviar, esAltaRepetida, esLlegada, guardarAlta, idsAlGuardar,
  llaveAlta, llaveLlegada, nuevaApertura, pasosDeAlta, pasosDeLlegada, puntitos, sigueSinMuestra, sinClasesPorSena, sinLaMuestra, textoListoAlta,
} from '@/lib/panel/alumnas/alta';
import { PAGO_VACIO, escribirMonto, tocarForma } from '@/lib/panel/alumnas/pago';
import { guardarPendiente, pendienteDe, soltarPendiente } from '@/lib/panel/alumnas/pendientes';

// Lo de la venta (la boleta, cuándo vence, lo que se lleva, la red caída, `VENTA_REPETIDA`) lo prueba `tests/alumnas-venta.test.ts`,
// la venta pendiente `tests/alumnas-pendientes.test.ts` y qué hacer con cada respuesta `tests/alumnas-guardar-venta.test.ts` (tarea 4).
const llena = { name: ' Marisol ', lastName: 'Aké ', phone: '+52 998 204 7781', email: ' marisol.ake@gmail.com ' };

describe('los datos de la alumna nueva', () => {
  it('todos obligatorios: el celular cuenta solo con número, no con la lada sola', () => {
    expect(datosCompletos(DATOS_VACIOS)).toBe(false);
    expect(datosCompletos(llena)).toBe(true);
    expect(datosCompletos({ ...llena, name: '   ' })).toBe(false);
    expect(datosCompletos({ ...llena, phone: '+52' })).toBe(false);
    expect(datosCompletos({ ...llena, email: '' })).toBe(false);
  });
  it('se mandan recortados (el servidor los normaliza y los vuelve a revisar)', () => {
    expect(datosParaEnviar(llena)).toEqual({ name: 'Marisol', lastName: 'Aké', phone: '+52 998 204 7781', email: 'marisol.ake@gmail.com' });
  });
  it('el campo del error: el del correo y la ruta de zod', () => {
    expect(campoDelError('email')).toBe('email');
    expect(campoDelError('datos.phone')).toBe('phone');
    expect(campoDelError('alumna.datos.lastName')).toBe('lastName');
    expect(campoDelError('paquete.pago')).toBeNull();
    expect(campoDelError(undefined)).toBeNull();
  });
  it('el correo de otra (p2-linea.js:294)', () => {
    expect(correoEsDe('Regina Canul')).toBe('Ya tenemos a Regina Canul con ese correo.');
  });
});

describe('los pasos y sus puntitos', () => {
  it('el alta: con quien vende, tres; sin vender ni cortesía, solo los datos', () => {
    expect(pasosDeAlta(true)).toEqual(['datos', 'paquete', 'pago']);
    expect(pasosDeAlta(false)).toEqual(['datos']);
    expect(puntitos(pasosDeAlta(true), 'paquete')).toEqual({ n: 2, de: 3 });
    expect(puntitos(pasosDeAlta(false), 'datos')).toBeNull();
  });
  it('«Llegó sin reserva» (D-38): la nueva, cuatro; sin clases, tres; con clases, solo el lugar y sin puntitos', () => {
    expect(pasosDeLlegada('nueva')).toEqual(['datos', 'paquete', 'lugar', 'pago']);
    expect(pasosDeLlegada('sin-clases')).toEqual(['paquete', 'lugar', 'pago']);
    expect(pasosDeLlegada('con-clases')).toEqual(['lugar']);
    expect(puntitos(pasosDeLlegada('nueva'), 'lugar')).toEqual({ n: 3, de: 4 });
    expect(puntitos(pasosDeLlegada('con-clases'), 'lugar')).toBeNull();
  });
  it('sin clases es la seña «Sin clases»; sin seña o con otra, no', () => {
    expect(sinClasesPorSena({ tipo: 'sin_clases' })).toBe(true);
    expect(sinClasesPorSena({ tipo: 'nueva' })).toBe(false);
    expect(sinClasesPorSena(null)).toBe(false);
  });
});

describe('los textos', () => {
  it('el «Listo» del alta (D-A2)', () => {
    expect(textoListoAlta('Marisol')).toBe('Listo. Marisol ya es alumna.');
  });
  it('el alta que ya había quedado: la copia de `ALTA_REPETIDA` es la del servidor, y la hoja dice otra cosa (D-A6)', () => {
    expect(esAltaRepetida(ALTA_REPETIDA)).toBe(true);
    expect(esAltaRepetida('Revisa los datos.')).toBe(false);
    expect(ALTA_YA_QUEDO).toBe('Esta alta ya había quedado guardada.');
  });
});

describe('la muestra que el servidor no le dio a la nueva (M8)', () => {
  it('sale apagada en la lista de la hoja; los demás, igual', () => {
    const ps = [{ key: 'muestra', isTrial: true, yaLaTomo: false }, { key: '12', isTrial: false, yaLaTomo: false }] as PaqueteParaVender[];
    expect(sinLaMuestra(ps).map((x) => [x.key, x.yaLaTomo])).toEqual([['muestra', true], ['12', false]]);
  });
});

describe('«Llegó sin reserva»: `llegada` según la hora (respuesta 1 del usuario, 2026-12-09)', () => {
  const diez = new Date('2026-12-09T16:00:00Z'); // 10:00 AM de Cancún
  it('ya empezó, o su reserva ya cerró: es una llegada (sin aviso a la alumna, «Recibió sin reserva a»)', () => {
    // A las 9:55 no ha empezado, pero la reserva ya cerró (`cierraMinutos`): el servidor ya da `acceso.reservar` en falso.
    expect(esLlegada({ startsAt: diez, acceso: { reservar: false } }, new Date('2026-12-09T15:55:00Z'))).toBe(true);
  });
  it('se cuenta al GUARDAR, no al abrir: abierta a las 9:50 (la clase se leyó con la reserva abierta), guardada a las 10:05 → llegada', () => {
    const leida = { startsAt: diez, acceso: { reservar: true } }; // como venía al abrir la hoja
    expect(esLlegada(leida, new Date('2026-12-09T15:50:00Z'))).toBe(false); // a la hora de abrir sería la reserva de siempre…
    expect(esLlegada(leida, new Date('2026-12-09T16:05:00Z'))).toBe(true); // …pero se guarda ya empezada: el servidor la rechazaría sin `llegada`
  });
  it('todavía se puede reservar: la reserva de siempre (con aviso, «Reservó a» y la ventana de siempre)', () => {
    expect(esLlegada({ startsAt: diez, acceso: { reservar: true } }, new Date('2026-12-09T13:00:00Z'))).toBe(false);
  });
  it('si se cerró con la hoja abierta, el servidor lo dice con un texto de `assertBookable` que la hoja reconoce', () => {
    const clase = { status: 'programada' as const, startsAt: diez, durationMinutes: 50, closedAt: null };
    const dijo = (ahora: Date, reglas = DEFAULT_BOOKING_RULES) => {
      try {
        assertBookable(clase, ahora, reglas, new Set());
        return '';
      } catch (e) {
        return (e as Error).message;
      }
    };
    expect(cerroLaReserva(dijo(new Date('2026-12-09T16:05:00Z')))).toBe(true); // «Esta clase ya empezó.»
    expect(cerroLaReserva(dijo(new Date('2026-12-09T15:55:00Z'), { ...DEFAULT_BOOKING_RULES, cierraMinutos: 10 }))).toBe(true); // «Ya no se puede reservar esta clase.»
    expect(cerroLaReserva('Esta clase está llena.')).toBe(false);
  });
});

describe('la venta pendiente lleva a la persona: la llave se arma y se consulta al guardar (2026-12-09)', () => {
  it('alta: la misma nueva (su celular, escrito de otra forma) reusa los ids; otra en la misma hoja, ids nuevos', () => {
    const creados = { ventaId: 'v-nuevo', altaId: 'a-nuevo' };
    guardarPendiente(llaveAlta('+52 998 204 7781'), { ventaId: 'v1', altaId: 'a1' }); // la red se cayó con Marisol
    expect(idsAlGuardar(llaveAlta('998 204 7781'), creados)).toEqual({ ventaId: 'v1', altaId: 'a1' });
    expect(idsAlGuardar(llaveAlta('998 111 2233'), creados)).toEqual(creados); // otra persona: nunca la venta de Marisol
    soltarPendiente(llaveAlta('998 204 7781'));
    expect(idsAlGuardar(llaveAlta('998 204 7781'), creados)).toEqual(creados);
  });
  it('llegada: en la misma clase, la misma alumna reusa la venta; otra, una nueva o la misma en otra clase, venta nueva', () => {
    const creados = { ventaId: 'v-nuevo' };
    guardarPendiente(llaveLlegada('c1', { studentId: 'ana' }), { ventaId: 'v1' });
    expect(idsAlGuardar(llaveLlegada('c1', { studentId: 'ana' }), creados)).toEqual({ ventaId: 'v1' });
    expect(idsAlGuardar(llaveLlegada('c1', { studentId: 'bea' }), creados)).toEqual(creados);
    expect(idsAlGuardar(llaveLlegada('c1', { phone: '998 204 7781' }), creados)).toEqual(creados);
    expect(idsAlGuardar(llaveLlegada('c2', { studentId: 'ana' }), creados)).toEqual(creados);
    guardarPendiente(llaveLlegada('c1', { phone: '+52 998 204 7781' }), { ventaId: 'v2' }); // una nueva, por su celular
    expect(idsAlGuardar(llaveLlegada('c1', { phone: '998 204 7781' }), creados)).toEqual({ ventaId: 'v2' });
    soltarPendiente(llaveLlegada('c1', { studentId: 'ana' }));
    soltarPendiente(llaveLlegada('c1', { phone: '998 204 7781' }));
  });
});

/*
 * El dinero del alta (tarea 9, «El dinero»), sin navegador: lo que se manda y qué pasa con la venta pendiente con cada
 * respuesta. La hoja (`PasosAlta`) solo pinta lo que dice `guardarAlta`.
 */
const DOCE: PaqueteParaVender = { key: '12', name: '12 clases', classes: 12, validityDays: 30, priceCents: 210000, isTrial: false, recommended: true, yaLaTomo: false, conOtraCuenta: null };
const IDS = { altaId: '00000000-0000-4000-8000-0000000000a1', ventaId: '00000000-0000-4000-8000-0000000000b1' };
const MARISOL = { name: 'Marisol', lastName: 'Aké', phone: '+52 998 204 7781', email: 'marisol@prueba.mx' };
const LLAVE = llaveAlta(MARISOL.phone);
const efectivo = tocarForma(PAGO_VACIO, 'efectivo');
afterEach(() => {
  soltarPendiente(LLAVE);
  soltarPendiente(llaveAlta('+52 998 111 2233'));
});

describe('lo que manda el alta: solo un pago que cuadra, con el precio que se enseñó y lo que se vio', () => {
  it('sin paquete: el `altaId` y los datos recortados, sin paquete; el servidor lo acepta', () => {
    const a = altaParaMandar(IDS, llena, null);
    expect(a).toEqual({ altaId: IDS.altaId, datos: datosParaEnviar(llena) });
    expect(datosSchema.safeParse(a!.datos).success).toBe(true);
  });
  it('con paquete y una forma: todo en esa forma, `precioVisto`, `vio` y el `ventaId` de la apertura; el servidor lo acepta', () => {
    const a = altaParaMandar(IDS, MARISOL, { p: DOCE, estado: efectivo });
    expect(a?.paquete).toEqual({
      ventaId: IDS.ventaId,
      typeKey: '12',
      vio: { clases: 12, vigenciaDias: 30 },
      pago: { cortesia: false, precioVisto: 210000, pagos: [{ method: 'efectivo', amountCents: 210000 }] },
    });
    expect(paqueteSchema.safeParse(a!.paquete).success).toBe(true);
  });
  it('con paquete y sin forma, o repartido sin cuadrar: nada (el botón va apagado)', () => {
    expect(altaParaMandar(IDS, MARISOL, { p: DOCE, estado: PAGO_VACIO })).toBeNull();
    const dos = escribirMonto(escribirMonto(tocarForma(efectivo, 'tarjeta'), 'efectivo', '1000'), 'tarjeta', '1000'); // faltan $100
    expect(altaParaMandar(IDS, MARISOL, { p: DOCE, estado: dos })).toBeNull();
  });
});

/** Una apertura de la hoja: nace con `IDS`; cada celular nuevo dentro de ella, con ids nuevos (`a-2`/`v-2`, …). */
const ap = () => {
  let n = 1;
  return nuevaApertura(IDS, () => (n++, { altaId: `a-${n}`, ventaId: `v-${n}` }));
};
const OTRA = { ...MARISOL, name: 'Paola', phone: '+52 998 111 2233', email: 'paola@prueba.mx' };
const bien = (studentId: string) => vi.fn(async () => ({ ok: true as const, data: { studentId } }));
const sinRed = async (): Promise<never> => {
  throw new TypeError('Failed to fetch');
};

describe('guardar el alta: la venta pendiente y cada respuesta', () => {
  it('si el pago no cuadra no se manda nada ni queda pendiente', async () => {
    const mandar = vi.fn();
    expect(await guardarAlta(MARISOL, ap(), { p: DOCE, estado: PAGO_VACIO }, mandar)).toBeNull();
    expect(mandar).not.toHaveBeenCalled();
    expect(pendienteDe(LLAVE)).toBeNull();
  });
  it('queda pendiente ANTES de mandar, con la llave de su celular y los ids nacidos al abrir', async () => {
    let enCamino: unknown = 'sin leer';
    await guardarAlta(MARISOL, ap(), null, async () => {
      enCamino = pendienteDe(LLAVE);
      return { ok: true, data: { studentId: 's1' } };
    });
    expect(enCamino).toEqual(IDS);
  });
  it('bien: se suelta', async () => {
    const r = await guardarAlta(MARISOL, ap(), null, bien('s1'));
    expect(r?.vuelta).toEqual({ tipo: 'bien', data: { studentId: 's1' } });
    expect(pendienteDe(LLAVE)).toBeNull();
  });
  it('sin respuesta: sigue pendiente y la siguiente apertura para el mismo celular (escrito de otra forma) manda los mismos ids', async () => {
    const r = await guardarAlta(MARISOL, ap(), { p: DOCE, estado: efectivo }, sinRed);
    expect(r?.vuelta).toEqual({ tipo: 'sin-respuesta' });
    expect(pendienteDe(LLAVE)).toEqual(IDS);
    const otraApertura = nuevaApertura({ altaId: 'a-otra', ventaId: 'v-otra' }, () => ({ altaId: 'x', ventaId: 'x' }));
    const mandar = bien('s1');
    await guardarAlta({ ...MARISOL, phone: '998 204 7781', email: 'corregido@prueba.mx' }, otraApertura, { p: DOCE, estado: efectivo }, mandar);
    expect(mandar).toHaveBeenCalledWith(expect.objectContaining({ altaId: IDS.altaId, paquete: expect.objectContaining({ ventaId: IDS.ventaId }) }));
  });
  it('en la MISMA apertura, el mismo celular escrito de otra forma (y el correo corregido) reusa los ids', async () => {
    const a = ap();
    await guardarAlta(MARISOL, a, { p: DOCE, estado: efectivo }, sinRed);
    const mandar = bien('s1');
    await guardarAlta({ ...MARISOL, phone: '998 204 7781', email: 'corregido@prueba.mx' }, a, { p: DOCE, estado: efectivo }, mandar);
    expect(mandar).toHaveBeenCalledWith(expect.objectContaining({ altaId: IDS.altaId, paquete: expect.objectContaining({ ventaId: IDS.ventaId }) }));
  });
  it('en la MISMA apertura, la red se cae con Marisol y escriben a otra persona: la segunda sale con ids nuevos (nunca los de Marisol)', async () => {
    const a = ap();
    await guardarAlta(MARISOL, a, { p: DOCE, estado: efectivo }, sinRed);
    expect(pendienteDe(LLAVE)).toEqual(IDS);
    const mandar = vi.fn(async () => ({ ok: false as const, message: 'Revisa los datos.' }));
    await guardarAlta(OTRA, a, { p: DOCE, estado: efectivo }, mandar);
    const [mando] = mandar.mock.calls[0] as unknown as [{ altaId: string; paquete: { ventaId: string } }];
    expect(mando.altaId).not.toBe(IDS.altaId);
    expect(mando.paquete.ventaId).not.toBe(IDS.ventaId);
    expect(pendienteDe(LLAVE)).toEqual(IDS); // la de Marisol pudo quedar: con un error de la otra, no se suelta
  });
  it('y si la otra queda (bien o ya había quedado), se sueltan también las pendientes de esta apertura', async () => {
    for (const vuelta of [bien('s2'), vi.fn(async () => ({ ok: false as const, message: ALTA_REPETIDA }))]) {
      const a = ap();
      await guardarAlta(MARISOL, a, null, sinRed);
      expect(pendienteDe(LLAVE)).toEqual(IDS);
      await guardarAlta(OTRA, a, null, vuelta);
      expect(pendienteDe(LLAVE)).toBeNull();
      expect(pendienteDe(llaveAlta(OTRA.phone))).toBeNull();
    }
  });
  it('la pendiente de otra apertura para otro celular no se toca', async () => {
    guardarPendiente(LLAVE, { altaId: 'a-vieja', ventaId: 'v-vieja' });
    await guardarAlta(OTRA, ap(), null, bien('s2'));
    expect(pendienteDe(LLAVE)).toEqual({ altaId: 'a-vieja', ventaId: 'v-vieja' });
  });
  it('`GENERIC_ERROR` (el servidor tronó sin saber si guardó) cuenta como sin respuesta: sigue pendiente', async () => {
    const r = await guardarAlta(MARISOL, ap(), null, async () => ({ ok: false, message: GENERIC_ERROR }));
    expect(r?.vuelta).toEqual({ tipo: 'sin-respuesta', mensaje: GENERIC_ERROR });
    expect(pendienteDe(LLAVE)).toEqual(IDS);
  });
  it('`ALTA_REPETIDA` y `VENTA_REPETIDA`: ya había quedado; se suelta y la hoja no enseña el texto del servidor', async () => {
    for (const message of [ALTA_REPETIDA, VENTA_REPETIDA]) {
      const r = await guardarAlta(MARISOL, ap(), null, async () => ({ ok: false, message }));
      expect(r?.vuelta).toEqual({ tipo: 'ya-quedo' });
      expect(pendienteDe(LLAVE)).toBeNull();
    }
  });
  it('un error de un campo (el correo ya es de otra): dice cuál, y se suelta', async () => {
    const r = await guardarAlta(MARISOL, ap(), null, async () => ({ ok: false, message: 'Ese correo ya es de otra alumna.', field: 'email' }));
    expect(r?.vuelta).toEqual({ tipo: 'error', mensaje: 'Ese correo ya es de otra alumna.' });
    expect(r?.campo).toBe('email');
    expect(pendienteDe(LLAVE)).toBeNull();
  });
  it('un error tras otro intento sin respuesta con esos ids: no se suelta (ese pudo quedar)', async () => {
    const a = ap();
    await guardarAlta(MARISOL, a, null, sinRed);
    await guardarAlta(MARISOL, a, null, async () => ({ ok: false, message: 'Revisa los datos.' }));
    expect(pendienteDe(LLAVE)).toEqual(IDS);
  });
});

describe('la muestra apagada se olvida al cambiar el celular (otro celular puede tomarla)', () => {
  it('con otro celular, vuelve a encenderse; con el mismo escrito de otra forma, o al cambiar otro dato, se queda apagada', () => {
    expect(sigueSinMuestra(true, MARISOL, { ...MARISOL, phone: '+52 998 111 2233' })).toBe(false);
    expect(sigueSinMuestra(true, MARISOL, { ...MARISOL, phone: '998 204 7781' })).toBe(true);
    expect(sigueSinMuestra(true, MARISOL, { ...MARISOL, name: 'Mari' })).toBe(true);
    expect(sigueSinMuestra(false, MARISOL, { ...MARISOL, name: 'Mari' })).toBe(false);
  });
});

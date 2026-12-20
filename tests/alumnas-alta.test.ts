import { afterEach, describe, expect, it, vi } from 'vitest';
import { assertBookable } from '@/lib/booking/book';
import { DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { ALTA_REPETIDA, datosSchema } from '@/lib/equipo/alumna-datos';
import type { PaqueteParaVender } from '@/lib/equipo/para-vender';
import { PRECIO_CAMBIO, VENTA_REPETIDA, paqueteSchema } from '@/lib/equipo/ventas';
import { GENERIC_ERROR } from '@/lib/messages';
import {
  ALTA_YA_QUEDO, altaParaMandar, campoDelError, cerroLaReserva, correoEsDe, DATOS_VACIOS, datosCompletos, datosParaEnviar, esAltaRepetida, esLlegada, guardarAlta, idsAlGuardar,
  guardarLlegada, guardarSoloElPaquete, guardarVenderYReservar, llaveAlta, llaveLlegada, llaveVenderYReservar, nuevaApertura, pasosDeAlta, pasosDeLlegada, puntitos, sigueSinMuestra, sinClasesPorSena, sinLaMuestra, textoListoAlta,
} from '@/lib/panel/alumnas/alta';
import { PAGO_VACIO, elegirReparto, escribirMonto, tocarForma } from '@/lib/panel/alumnas/pago';
import { ventaParaMandar } from '@/lib/panel/alumnas/venta';
import { guardarPendiente, pendienteDe, soltarPendiente } from '@/lib/panel/alumnas/pendientes';

// Lo de la venta (la boleta, cuándo vence, lo que se lleva, la red caída, `VENTA_REPETIDA`) lo prueba `tests/alumnas-venta.test.ts`,
// la venta pendiente `tests/alumnas-pendientes.test.ts` y qué hacer con cada respuesta `tests/alumnas-guardar-venta.test.ts` (tarea 4).
const llena = { name: ' Marisol ', lastName: 'Aké ', phone: '+52 998 111 2244', email: ' marisol.ake@prueba.mx ' };

describe('los datos de la alumna nueva', () => {
  it('todos obligatorios: el celular cuenta solo con número, no con la lada sola', () => {
    expect(datosCompletos(DATOS_VACIOS)).toBe(false);
    expect(datosCompletos(llena)).toBe(true);
    expect(datosCompletos({ ...llena, name: '   ' })).toBe(false);
    expect(datosCompletos({ ...llena, phone: '+52' })).toBe(false);
    expect(datosCompletos({ ...llena, email: '' })).toBe(false);
  });
  it('se mandan recortados (el servidor los normaliza y los vuelve a revisar)', () => {
    expect(datosParaEnviar(llena)).toEqual({ name: 'Marisol', lastName: 'Aké', phone: '+52 998 111 2244', email: 'marisol.ake@prueba.mx' });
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
    const clase = { status: 'programada' as const, startsAt: diez, durationMinutes: 50, closedAt: null, abiertaSolaAt: null };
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
    guardarPendiente(llaveAlta('+52 998 111 2244'), { ventaId: 'v1', altaId: 'a1' }); // la red se cayó con Marisol
    expect(idsAlGuardar(llaveAlta('998 111 2244'), creados)).toEqual({ ventaId: 'v1', altaId: 'a1' });
    expect(idsAlGuardar(llaveAlta('998 111 2233'), creados)).toEqual(creados); // otra persona: nunca la venta de Marisol
    soltarPendiente(llaveAlta('998 111 2244'));
    expect(idsAlGuardar(llaveAlta('998 111 2244'), creados)).toEqual(creados);
  });
  it('llegada: en la misma clase, la misma alumna reusa la venta; otra, una nueva o la misma en otra clase, venta nueva', () => {
    const creados = { ventaId: 'v-nuevo' };
    guardarPendiente(llaveLlegada('c1', { studentId: 'ana' }), { ventaId: 'v1' });
    expect(idsAlGuardar(llaveLlegada('c1', { studentId: 'ana' }), creados)).toEqual({ ventaId: 'v1' });
    expect(idsAlGuardar(llaveLlegada('c1', { studentId: 'bea' }), creados)).toEqual(creados);
    expect(idsAlGuardar(llaveLlegada('c1', { phone: '998 111 2244' }), creados)).toEqual(creados);
    expect(idsAlGuardar(llaveLlegada('c2', { studentId: 'ana' }), creados)).toEqual(creados);
    guardarPendiente(llaveLlegada('c1', { phone: '+52 998 111 2244' }), { ventaId: 'v2' }); // una nueva, por su celular
    expect(idsAlGuardar(llaveLlegada('c1', { phone: '998 111 2244' }), creados)).toEqual({ ventaId: 'v2' });
    soltarPendiente(llaveLlegada('c1', { studentId: 'ana' }));
    soltarPendiente(llaveLlegada('c1', { phone: '998 111 2244' }));
  });
});

/*
 * El dinero del alta (tarea 9, «El dinero»), sin navegador: lo que se manda y qué pasa con la venta pendiente con cada
 * respuesta. La hoja (`PasosAlta`) solo pinta lo que dice `guardarAlta`.
 */
const DOCE: PaqueteParaVender = { key: '12', name: '12 clases', classes: 12, validityDays: 30, priceCents: 210000, isTrial: false, recommended: true, yaLaTomo: false, conOtraCuenta: null };
const IDS = { altaId: '00000000-0000-4000-8000-0000000000a1', ventaId: '00000000-0000-4000-8000-0000000000b1' };
const MARISOL = { name: 'Marisol', lastName: 'Aké', phone: '+52 998 111 2244', email: 'marisol@prueba.mx' };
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
    const dos = escribirMonto(escribirMonto(tocarForma(elegirReparto(efectivo, true), 'tarjeta'), 'efectivo', '1000'), 'tarjeta', '1000'); // faltan $100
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
    await guardarAlta({ ...MARISOL, phone: '998 111 2244', email: 'corregido@prueba.mx' }, otraApertura, { p: DOCE, estado: efectivo }, mandar);
    expect(mandar).toHaveBeenCalledWith(expect.objectContaining({ altaId: IDS.altaId, paquete: expect.objectContaining({ ventaId: IDS.ventaId }) }));
  });
  it('sin respuesta y otra apertura pasados 15 minutos: los ids nacidos en ella, nunca los del alta vieja', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      await guardarAlta(MARISOL, ap(), { p: DOCE, estado: efectivo }, sinRed);
      vi.setSystemTime(Date.now() + 16 * 60_000);
      const mandar = bien('s1');
      await guardarAlta(MARISOL, nuevaApertura({ altaId: 'a-otra', ventaId: 'v-otra' }, () => ({ altaId: 'x', ventaId: 'x' })), { p: DOCE, estado: efectivo }, mandar);
      expect(mandar).toHaveBeenCalledWith(expect.objectContaining({ altaId: 'a-otra', paquete: expect.objectContaining({ ventaId: 'v-otra' }) }));
    } finally {
      vi.useRealTimers();
    }
  });
  it('en la MISMA apertura, el mismo celular escrito de otra forma (y el correo corregido) reusa los ids', async () => {
    const a = ap();
    await guardarAlta(MARISOL, a, { p: DOCE, estado: efectivo }, sinRed);
    const mandar = bien('s1');
    await guardarAlta({ ...MARISOL, phone: '998 111 2244', email: 'corregido@prueba.mx' }, a, { p: DOCE, estado: efectivo }, mandar);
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
    expect(sigueSinMuestra(true, MARISOL, { ...MARISOL, phone: '998 111 2244' })).toBe(true);
    expect(sigueSinMuestra(true, MARISOL, { ...MARISOL, name: 'Mari' })).toBe(true);
    expect(sigueSinMuestra(false, MARISOL, { ...MARISOL, name: 'Mari' })).toBe(false);
  });
});

/*
 * «Llegó sin reserva» (tarea 13): el dinero con las reglas de las cuatro hojas que venden (`guardarVenta`) y los ids por
 * persona dentro de una apertura (como el alta, decidido por el usuario el 2026-12-12): la llave `llego:${classId}:${huella}`
 * se arma al guardar. `llegada` se cuenta al guardar (respuesta 1), y si la reserva se cerró con la hoja abierta se manda
 * otra vez con `llegada: true` y el mismo `ventaId`. La hoja (`PasosLlegada`) solo pinta lo que dice `guardarLlegada`.
 */
describe('guardar una llegada: la hora, la venta pendiente por persona y cada respuesta', () => {
  const EMPIEZA = new Date('2026-12-09T16:00:00Z'); // 10:00 AM en Cancún
  const abierta = { id: 'k1', startsAt: EMPIEZA, acceso: { reservar: true } };
  const antes = () => new Date('2026-12-09T15:50:00Z');
  const despues = () => new Date('2026-12-09T16:05:00Z');
  const ANA = { tipo: 'existe' as const, studentId: 'ana' };
  const BEA = { tipo: 'existe' as const, studentId: 'bea' };
  const NUEVA = { tipo: 'nueva' as const, datos: { ...MARISOL, name: ' Marisol ' } };
  const L_ANA = llaveLlegada('k1', { studentId: 'ana' });
  const L_BEA = llaveLlegada('k1', { studentId: 'bea' });
  const L_NUEVA = llaveLlegada('k1', { phone: MARISOL.phone });
  const L_NUEVA_OTRO = llaveLlegada('k1', { phone: '998 111 2233' });
  const V1 = '00000000-0000-4000-8000-0000000000c1';
  const apL = () => {
    let n = 1;
    return nuevaApertura({ ventaId: V1 }, () => (n++, { ventaId: `v-${n}` }));
  };
  const conDoce = { p: DOCE, estado: efectivo };
  const recibida = vi.fn(async () => ({ ok: true as const, data: { reformerNumber: 4 } }));
  type Mando = { classId: string; reformerId: string; alumna: unknown; paquete?: { ventaId: string }; llegada: boolean };
  const mandado = (f: { mock: { calls: unknown[][] } }, i = 0) => f.mock.calls[i][0] as Mando;
  afterEach(() => {
    for (const l of [L_ANA, L_BEA, L_NUEVA, L_NUEVA_OTRO]) soltarPendiente(l);
    recibida.mockClear();
  });

  it('si el pago no cuadra no se manda nada ni queda pendiente', async () => {
    const mandar = vi.fn();
    expect(await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: ANA }, apL(), { p: DOCE, estado: PAGO_VACIO }, mandar, despues)).toBeNull();
    expect(mandar).not.toHaveBeenCalled();
    expect(pendienteDe(L_ANA)).toBeNull();
  });
  it('lo que manda: la clase, el lugar, quién (la nueva con sus datos recortados) y el paquete con el `ventaId` de la apertura', async () => {
    await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: NUEVA }, apL(), conDoce, recibida, despues);
    const m = mandado(recibida);
    expect(m).toMatchObject({ classId: 'k1', reformerId: 'rf4', alumna: { tipo: 'nueva', datos: datosParaEnviar(NUEVA.datos) }, llegada: true });
    expect(m.paquete).toEqual({ ventaId: V1, typeKey: '12', vio: { clases: 12, vigenciaDias: 30 }, pago: { cortesia: false, precioVisto: 210000, pagos: [{ method: 'efectivo', amountCents: 210000 }] } });
    expect(paqueteSchema.safeParse(m.paquete).success).toBe(true);
  });
  it('la que ya tiene clases: sin paquete, solo su id', async () => {
    await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: ANA }, apL(), null, recibida, despues);
    expect(mandado(recibida)).toEqual({ classId: 'k1', reformerId: 'rf4', alumna: { tipo: 'existe', studentId: 'ana' }, llegada: true });
  });
  it('`llegada` se cuenta al GUARDAR: antes de empezar con la reserva abierta, la reserva de siempre; ya empezada o con la reserva cerrada, llegada', async () => {
    await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: ANA }, apL(), null, recibida, antes);
    expect(mandado(recibida, 0).llegada).toBe(false);
    await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: ANA }, apL(), null, recibida, despues);
    expect(mandado(recibida, 1).llegada).toBe(true);
    await guardarLlegada({ clase: { ...abierta, acceso: { reservar: false } }, reformerId: 'rf4', quien: ANA }, apL(), null, recibida, antes);
    expect(mandado(recibida, 2).llegada).toBe(true);
  });
  it('la reserva se cerró con la hoja abierta: se manda otra vez con `llegada: true` y el MISMO `ventaId`', async () => {
    for (const cerro of ['Esta clase ya empezó.', 'Ya no se puede reservar esta clase.']) {
      const mandar = vi.fn(async (x: { llegada: boolean }) => (x.llegada ? { ok: true as const, data: { reformerNumber: 4 } } : { ok: false as const, message: cerro }));
      const r = await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: ANA }, apL(), conDoce, mandar, antes);
      expect(mandar).toHaveBeenCalledTimes(2);
      expect([mandado(mandar, 0).llegada, mandado(mandar, 1).llegada]).toEqual([false, true]);
      expect(mandado(mandar, 1).paquete?.ventaId).toBe(mandado(mandar, 0).paquete?.ventaId);
      expect(r?.vuelta).toEqual({ tipo: 'bien', data: { reformerNumber: 4 } });
      expect(pendienteDe(L_ANA)).toBeNull();
    }
  });
  it('«ya empezó» y el segundo envío (`llegada: true`, mismo `ventaId`) se queda sin red: sigue pendiente y la siguiente apertura manda el mismo `ventaId`', async () => {
    const mandar = vi.fn(async (x: { llegada: boolean }) => {
      if (x.llegada) throw new TypeError('Failed to fetch');
      return { ok: false as const, message: 'Esta clase ya empezó.' };
    });
    const r = await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: ANA }, apL(), conDoce, mandar, antes);
    expect(mandar).toHaveBeenCalledTimes(2);
    expect(mandado(mandar, 1)).toMatchObject({ llegada: true, paquete: { ventaId: V1 } });
    expect(r?.vuelta).toEqual({ tipo: 'sin-respuesta' });
    expect(pendienteDe(L_ANA)).toEqual({ ventaId: V1 });
    const otra = nuevaApertura({ ventaId: 'v-otra' }, () => ({ ventaId: 'x' }));
    await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: ANA }, otra, conDoce, recibida, despues);
    expect(mandado(recibida).paquete?.ventaId).toBe(V1);
    expect(pendienteDe(L_ANA)).toBeNull();
  });
  it('ese mismo reintento sin paquete (la que ya tiene clases): sin `ventaId` y nada pendiente', async () => {
    const mandar = vi.fn(async (x: { llegada: boolean }) => {
      if (x.llegada) throw new TypeError('Failed to fetch');
      return { ok: false as const, message: 'Esta clase ya empezó.' };
    });
    const r = await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: ANA }, apL(), null, mandar, antes);
    expect(mandar).toHaveBeenCalledTimes(2);
    expect(mandado(mandar, 1)).toEqual({ classId: 'k1', reformerId: 'rf4', alumna: { tipo: 'existe', studentId: 'ana' }, llegada: true });
    expect(r?.vuelta).toEqual({ tipo: 'sin-respuesta' });
    expect(pendienteDe(L_ANA)).toBeNull();
  });
  it('con `llegada: true` ya mandada, un «ya empezó» no se vuelve a mandar', async () => {
    const mandar = vi.fn(async () => ({ ok: false as const, message: 'Esta clase ya empezó.' }));
    await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: ANA }, apL(), null, mandar, despues);
    expect(mandar).toHaveBeenCalledTimes(1);
  });
  it('con paquete, queda pendiente ANTES de mandar, con la llave de la persona en esa clase y los ids nacidos al abrir', async () => {
    let enCamino: unknown = 'sin leer';
    await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: NUEVA }, apL(), conDoce, async () => {
      enCamino = pendienteDe(L_NUEVA);
      return { ok: true, data: { reformerNumber: 4 } };
    }, despues);
    expect(enCamino).toEqual({ ventaId: V1 });
    expect(pendienteDe(L_NUEVA)).toBeNull();
  });
  it('sin paquete (la que ya tiene clases) no queda nada pendiente, ni con la red caída', async () => {
    let enCamino: unknown = 'sin leer';
    await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: ANA }, apL(), null, async () => {
      enCamino = pendienteDe(L_ANA);
      return { ok: true, data: { reformerNumber: 4 } };
    }, despues);
    expect(enCamino).toBeNull();
    const r = await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: ANA }, apL(), null, sinRed, despues);
    expect(r?.vuelta).toEqual({ tipo: 'sin-respuesta' });
    expect(pendienteDe(L_ANA)).toBeNull();
  });
  it('sin respuesta con paquete: sigue pendiente, y la siguiente apertura para la misma persona en esa clase manda el mismo `ventaId`', async () => {
    const r = await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: NUEVA }, apL(), conDoce, sinRed, despues);
    expect(r?.vuelta).toEqual({ tipo: 'sin-respuesta' });
    expect(pendienteDe(L_NUEVA)).toEqual({ ventaId: V1 });
    const otra = nuevaApertura({ ventaId: 'v-otra' }, () => ({ ventaId: 'x' }));
    // El mismo celular escrito de otra forma es la misma persona.
    await guardarLlegada({ clase: abierta, reformerId: 'rf2', quien: { tipo: 'nueva', datos: { ...MARISOL, phone: '998 111 2244' } } }, otra, conDoce, recibida, despues);
    expect(mandado(recibida).paquete?.ventaId).toBe(V1);
  });
  it('sin respuesta con paquete y otra apertura pasados 15 minutos: el `ventaId` nacido en ella, nunca el de la venta vieja', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: ANA }, apL(), conDoce, sinRed, despues);
      vi.setSystemTime(Date.now() + 16 * 60_000);
      await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: ANA }, nuevaApertura({ ventaId: 'v-otra' }, () => ({ ventaId: 'x' })), conDoce, recibida, despues);
      expect(mandado(recibida).paquete?.ventaId).toBe('v-otra');
    } finally {
      vi.useRealTimers();
    }
  });
  it('en la MISMA apertura, la red se cae con Ana y eligen a Bea: Bea sale con un `ventaId` nuevo (nunca el de Ana)', async () => {
    const a = apL();
    await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: ANA }, a, conDoce, sinRed, despues);
    expect(pendienteDe(L_ANA)).toEqual({ ventaId: V1 });
    const mandar = vi.fn(async () => ({ ok: false as const, message: 'Alguien acaba de tomar ese lugar. Elige otro.' }));
    await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: BEA }, a, conDoce, mandar, despues);
    expect(mandado(mandar).paquete?.ventaId).not.toBe(V1);
    expect(pendienteDe(L_ANA)).toEqual({ ventaId: V1 }); // la de Ana pudo quedar: con un error de Bea, no se suelta
    // Y Ana otra vez en la misma apertura: su mismo id.
    await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: ANA }, a, conDoce, recibida, despues);
    expect(mandado(recibida).paquete?.ventaId).toBe(V1);
  });
  it('si Bea queda (bien o ya había quedado), la venta en duda de Ana (otra alumna que ya existe) sigue pendiente', async () => {
    for (const vuelta of [recibida, vi.fn(async () => ({ ok: false as const, message: VENTA_REPETIDA }))]) {
      const a = apL();
      await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: ANA }, a, conDoce, sinRed, despues);
      await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: BEA }, a, conDoce, vuelta, despues);
      expect(pendienteDe(L_ANA)).toEqual({ ventaId: V1 });
      expect(pendienteDe(L_BEA)).toBeNull();
      soltarPendiente(L_ANA);
    }
  });
  it('si la siguiente queda, se suelta la de una alumna nueva en duda de esta apertura (el celular corregido es la misma persona)', async () => {
    for (const vuelta of [recibida, vi.fn(async () => ({ ok: false as const, message: VENTA_REPETIDA }))]) {
      const a = apL();
      await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: { tipo: 'nueva', datos: { ...MARISOL, phone: '998 111 2233' } } }, a, conDoce, sinRed, despues);
      expect(pendienteDe(L_NUEVA_OTRO)).toEqual({ ventaId: V1 });
      await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: NUEVA }, a, conDoce, vuelta, despues);
      expect(pendienteDe(L_NUEVA_OTRO)).toBeNull();
      expect(pendienteDe(L_NUEVA)).toBeNull();
    }
  });
  it('la pendiente de otra apertura no se toca', async () => {
    guardarPendiente(L_ANA, { ventaId: 'v-vieja' });
    await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: BEA }, apL(), conDoce, recibida, despues);
    expect(pendienteDe(L_ANA)).toEqual({ ventaId: 'v-vieja' });
  });
  it('`GENERIC_ERROR` cuenta como sin respuesta: con paquete sigue pendiente; sin paquete, nada pendiente', async () => {
    const tronoElServidor = async () => ({ ok: false as const, message: GENERIC_ERROR });
    expect((await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: ANA }, apL(), conDoce, tronoElServidor, despues))?.vuelta).toEqual({ tipo: 'sin-respuesta', mensaje: GENERIC_ERROR });
    expect(pendienteDe(L_ANA)).toEqual({ ventaId: V1 });
    soltarPendiente(L_ANA);
    expect((await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: ANA }, apL(), null, tronoElServidor, despues))?.vuelta).toEqual({ tipo: 'sin-respuesta', mensaje: GENERIC_ERROR });
    expect(pendienteDe(L_ANA)).toBeNull();
  });
  it('`VENTA_REPETIDA`: ya había quedado; se suelta y la hoja no enseña el texto del servidor (habla de «Vender paquete»)', async () => {
    const r = await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: ANA }, apL(), conDoce, async () => ({ ok: false, message: VENTA_REPETIDA }), despues);
    expect(r?.vuelta).toEqual({ tipo: 'ya-quedo' });
    expect(pendienteDe(L_ANA)).toBeNull();
  });
  it('un error de un campo de la nueva (el correo ya es de otra): dice cuál, y se suelta', async () => {
    const r = await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: NUEVA }, apL(), conDoce, async () => ({ ok: false, message: 'Ese correo ya es de otra alumna.', field: 'alumna.datos.email' }), despues);
    expect(r?.vuelta).toEqual({ tipo: 'error', mensaje: 'Ese correo ya es de otra alumna.' });
    expect(r?.campo).toBe('email');
    expect(pendienteDe(L_NUEVA)).toBeNull();
  });
  it('el precio cambió: pide volver a leer los paquetes', async () => {
    const r = await guardarLlegada({ clase: abierta, reformerId: 'rf4', quien: ANA }, apL(), conDoce, async () => ({ ok: false, message: PRECIO_CAMBIO }), despues);
    expect(r?.vuelta).toEqual({ tipo: 'releer', mensaje: PRECIO_CAMBIO });
  });
});

describe('vender y reservar (tarea 14): las dos cosas o ninguna, la venta pendiente de ella en esa clase y cada respuesta', () => {
  const REGINA = { classId: 'k1', reformerId: 'rf4', studentId: 'rc' };
  const L_REGINA = llaveVenderYReservar('rc', 'k1');
  const L_OTRA_CLASE = llaveVenderYReservar('rc', 'k2');
  const V1 = '00000000-0000-4000-8000-0000000000d1';
  const apV = () => {
    let n = 1;
    return nuevaApertura({ ventaId: V1 }, () => (n++, { ventaId: `v-${n}` }));
  };
  const conDoce = { p: DOCE, estado: efectivo };
  const recibida = vi.fn(async () => ({ ok: true as const, data: { reformerNumber: 4 } }));
  type Mando = { classId: string; reformerId: string; alumna: unknown; paquete?: { ventaId: string }; llegada: boolean };
  const mandado = (f: { mock: { calls: unknown[][] } }, i = 0) => f.mock.calls[i][0] as Mando;
  afterEach(() => {
    for (const l of [L_REGINA, L_OTRA_CLASE, llaveVenderYReservar('bea', 'k1')]) soltarPendiente(l);
    recibida.mockClear();
  });

  it('la llave lleva a la alumna y la clase', () => {
    expect(L_REGINA).toBe('vender-y-reservar:rc:k1');
  });
  it('si el pago no cuadra no se manda nada ni queda pendiente', async () => {
    const mandar = vi.fn();
    expect(await guardarVenderYReservar(REGINA, apV(), { p: DOCE, estado: PAGO_VACIO }, mandar)).toBeNull();
    expect(mandar).not.toHaveBeenCalled();
    expect(pendienteDe(L_REGINA)).toBeNull();
  });
  it('manda una sola llamada: la clase, el lugar, ella y el paquete con el `ventaId` de la apertura; nunca es llegada (le avisamos)', async () => {
    const r = await guardarVenderYReservar(REGINA, apV(), conDoce, recibida);
    expect(recibida).toHaveBeenCalledTimes(1);
    const m = mandado(recibida);
    expect(m).toEqual({
      classId: 'k1', reformerId: 'rf4', alumna: { tipo: 'existe', studentId: 'rc' }, llegada: false,
      paquete: { ventaId: V1, typeKey: '12', vio: { clases: 12, vigenciaDias: 30 }, pago: { cortesia: false, precioVisto: 210000, pagos: [{ method: 'efectivo', amountCents: 210000 }] } },
    });
    expect(paqueteSchema.safeParse(m.paquete).success).toBe(true);
    expect(r).toEqual({ tipo: 'bien', data: { reformerNumber: 4 } });
    expect(pendienteDe(L_REGINA)).toBeNull();
  });
  it('un «ya empezó» no se vuelve a mandar como llegada (aquí no se recibe a nadie)', async () => {
    const mandar = vi.fn(async () => ({ ok: false as const, message: 'Esta clase ya empezó.' }));
    expect(await guardarVenderYReservar(REGINA, apV(), conDoce, mandar)).toEqual({ tipo: 'error', mensaje: 'Esta clase ya empezó.' });
    expect(mandar).toHaveBeenCalledTimes(1);
  });
  it('queda pendiente ANTES de mandar, con su llave y el id nacido al abrir', async () => {
    let enCamino: unknown = 'sin leer';
    await guardarVenderYReservar(REGINA, apV(), conDoce, async () => {
      enCamino = pendienteDe(L_REGINA);
      return { ok: true, data: { reformerNumber: 4 } };
    });
    expect(enCamino).toEqual({ ventaId: V1 });
  });
  it('sin respuesta y otra apertura pasados 15 minutos: el `ventaId` nacido en ella, nunca el de la venta vieja', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      await guardarVenderYReservar(REGINA, apV(), conDoce, sinRed);
      vi.setSystemTime(Date.now() + 14 * 60_000);
      expect(pendienteDe(L_REGINA)).toEqual({ ventaId: V1 });
      vi.setSystemTime(Date.now() + 2 * 60_000);
      await guardarVenderYReservar(REGINA, nuevaApertura({ ventaId: 'v-otra' }, () => ({ ventaId: 'x' })), conDoce, recibida);
      expect(mandado(recibida).paquete?.ventaId).toBe('v-otra');
    } finally {
      vi.useRealTimers();
    }
  });
  it('sin respuesta: sigue pendiente; la siguiente apertura para ella en esa clase manda el MISMO `ventaId`; en otra clase, otro', async () => {
    expect(await guardarVenderYReservar(REGINA, apV(), conDoce, sinRed)).toEqual({ tipo: 'sin-respuesta' });
    expect(pendienteDe(L_REGINA)).toEqual({ ventaId: V1 });
    await guardarVenderYReservar(REGINA, nuevaApertura({ ventaId: 'v-otra' }, () => ({ ventaId: 'x' })), conDoce, recibida);
    expect(mandado(recibida).paquete?.ventaId).toBe(V1);
    expect(pendienteDe(L_REGINA)).toBeNull(); // quedó: se suelta
    await guardarVenderYReservar({ ...REGINA, classId: 'k2' }, nuevaApertura({ ventaId: 'v-k2' }, () => ({ ventaId: 'x' })), conDoce, recibida);
    expect(mandado(recibida, 1).paquete?.ventaId).toBe('v-k2');
  });
  it('en los reintentos de la misma apertura, el mismo `ventaId` (doble toque o red caída dan la primera venta)', async () => {
    const a = apV();
    await guardarVenderYReservar(REGINA, a, conDoce, sinRed);
    const mandar = vi.fn(async () => ({ ok: false as const, message: 'Alguien acaba de tomar ese lugar. Elige otro.' }));
    await guardarVenderYReservar({ ...REGINA, reformerId: 'rf5' }, a, conDoce, mandar);
    await guardarVenderYReservar({ ...REGINA, reformerId: 'rf2' }, a, conDoce, recibida);
    expect([mandado(mandar).paquete?.ventaId, mandado(recibida).paquete?.ventaId]).toEqual([V1, V1]);
  });
  it('otra alumna en la misma apertura nunca hereda la venta en duda de la anterior', async () => {
    const a = apV();
    await guardarVenderYReservar(REGINA, a, conDoce, sinRed);
    await guardarVenderYReservar({ ...REGINA, studentId: 'bea' }, a, conDoce, recibida);
    expect(mandado(recibida).paquete?.ventaId).not.toBe(V1);
  });
  it('si otra alumna queda (bien o ya había quedado), la venta en duda de la anterior (otra alumna que ya existe) sigue pendiente', async () => {
    for (const vuelta of [recibida, vi.fn(async () => ({ ok: false as const, message: VENTA_REPETIDA }))]) {
      const a = apV();
      await guardarVenderYReservar(REGINA, a, conDoce, sinRed);
      await guardarVenderYReservar({ ...REGINA, studentId: 'bea' }, a, conDoce, vuelta);
      expect(pendienteDe(L_REGINA)).toEqual({ ventaId: V1 });
      expect(pendienteDe(llaveVenderYReservar('bea', 'k1'))).toBeNull();
      soltarPendiente(L_REGINA);
    }
  });
  it('si ella misma queda en la misma apertura, su venta en duda se suelta (la misma llave)', async () => {
    const a = apV();
    await guardarVenderYReservar(REGINA, a, conDoce, sinRed);
    await guardarVenderYReservar({ ...REGINA, reformerId: 'rf2' }, a, conDoce, recibida);
    expect(pendienteDe(L_REGINA)).toBeNull();
  });
  it('`GENERIC_ERROR` cuenta como sin respuesta: sigue pendiente', async () => {
    expect(await guardarVenderYReservar(REGINA, apV(), conDoce, async () => ({ ok: false as const, message: GENERIC_ERROR }))).toEqual({ tipo: 'sin-respuesta', mensaje: GENERIC_ERROR });
    expect(pendienteDe(L_REGINA)).toEqual({ ventaId: V1 });
  });
  it('`VENTA_REPETIDA`: ya había quedado; se suelta y la hoja no enseña el texto del servidor', async () => {
    guardarPendiente(L_REGINA, { ventaId: V1 });
    expect(await guardarVenderYReservar(REGINA, apV(), conDoce, async () => ({ ok: false as const, message: VENTA_REPETIDA }))).toEqual({ tipo: 'ya-quedo' });
    expect(pendienteDe(L_REGINA)).toBeNull();
  });
  it('un error (el lugar ganado, la clase llena) se suelta: no quedó nada (una transacción)', async () => {
    for (const message of ['Alguien acaba de tomar ese lugar. Elige otro.', 'Esta clase está llena.']) {
      expect(await guardarVenderYReservar(REGINA, apV(), conDoce, async () => ({ ok: false as const, message }))).toEqual({ tipo: 'error', mensaje: message });
      expect(pendienteDe(L_REGINA)).toBeNull();
    }
  });
  it('el precio cambió: pide volver a leer los paquetes', async () => {
    expect(await guardarVenderYReservar(REGINA, apV(), conDoce, async () => ({ ok: false as const, message: PRECIO_CAMBIO }))).toEqual({ tipo: 'releer', mensaje: PRECIO_CAMBIO });
  });
  it('la cortesía se manda sin formas y con el precio visto', async () => {
    await guardarVenderYReservar(REGINA, apV(), { p: DOCE, estado: { ...PAGO_VACIO, cortesia: true } }, recibida);
    expect(mandado(recibida).paquete).toMatchObject({ pago: { cortesia: true } });
    expect(paqueteSchema.safeParse(mandado(recibida).paquete).success).toBe(true);
  });
});

describe('«Venderle solo el paquete» (la clase se llenó, dibujo de lo apartado parte 2): vende sin reservar, una sola vez', () => {
  const PEDIDO = { classId: 'k1', studentId: 'rc' };
  const L = llaveVenderYReservar('rc', 'k1');
  const V1 = '00000000-0000-4000-8000-0000000000e1';
  const apV = () => {
    let n = 1;
    return nuevaApertura({ ventaId: V1 }, () => (n++, { ventaId: `v-${n}` }));
  };
  const conDoce = { p: DOCE, estado: efectivo };
  const vendida = vi.fn(async () => ({ ok: true as const, data: { packageId: 'pk1' } }));
  const llena = async () => ({ ok: false as const, message: 'Esta clase está llena.' });
  const mandado = (f: { mock: { calls: unknown[][] } }, i = 0) => f.mock.calls[i][0] as Record<string, unknown> & { ventaId: string };
  afterEach(() => {
    soltarPendiente(L);
    vendida.mockClear();
  });

  it('si el pago no cuadra no se manda nada ni queda pendiente', async () => {
    const mandar = vi.fn();
    expect(await guardarSoloElPaquete(PEDIDO, apV(), { p: DOCE, estado: PAGO_VACIO }, mandar)).toBeNull();
    expect(mandar).not.toHaveBeenCalled();
    expect(pendienteDe(L)).toBeNull();
  });
  it('no reserva: manda la venta de la ficha (ella y el paquete), sin clase ni lugar', async () => {
    expect(await guardarSoloElPaquete(PEDIDO, apV(), conDoce, vendida)).toEqual({ tipo: 'bien', data: { packageId: 'pk1' } });
    expect(vendida).toHaveBeenCalledTimes(1);
    const m = mandado(vendida);
    expect(m).not.toHaveProperty('classId');
    expect(m).not.toHaveProperty('reformerId');
    expect(m).not.toHaveProperty('llegada');
    expect(m).toEqual(ventaParaMandar('rc', DOCE, V1, efectivo)); // lo mismo que manda vender desde la ficha
    expect(pendienteDe(L)).toBeNull();
  });
  it('el monto y la forma de pago, iguales a la venta normal y a vender y reservar (efectivo, dos formas y cortesía)', async () => {
    const dos = escribirMonto(tocarForma(elegirReparto(efectivo, true), 'tarjeta'), 'efectivo', '1000');
    for (const estado of [efectivo, dos, { ...PAGO_VACIO, cortesia: true }]) {
      const recibida = vi.fn(async () => ({ ok: true as const, data: { reformerNumber: 4 } }));
      const vende = vi.fn(async () => ({ ok: true as const, data: {} }));
      await guardarVenderYReservar({ ...PEDIDO, reformerId: 'rf4' }, apV(), { p: DOCE, estado }, recibida);
      await guardarSoloElPaquete(PEDIDO, apV(), { p: DOCE, estado }, vende);
      const deVyR = (mandado(recibida) as unknown as { paquete: { ventaId: string } }).paquete;
      expect(mandado(vende)).toEqual({ studentId: 'rc', ...deVyR, ventaId: mandado(vende).ventaId });
      expect(paqueteSchema.safeParse(deVyR).success).toBe(true);
    }
  });
  it('tras la clase llena, el MISMO `ventaId` que la venta y reserva que no quedó: el servidor nunca hace dos ventas', async () => {
    const a = apV();
    expect(await guardarVenderYReservar({ ...PEDIDO, reformerId: 'rf4' }, a, conDoce, llena)).toEqual({ tipo: 'error', mensaje: 'Esta clase está llena.' });
    expect(pendienteDe(L)).toBeNull(); // no quedó nada (una transacción)
    await guardarSoloElPaquete(PEDIDO, a, conDoce, vendida);
    expect(mandado(vendida).ventaId).toBe(V1);
  });
  it('doble toque o reintento tras la red caída: el mismo `ventaId`; sigue pendiente hasta que contesta y se suelta al quedar', async () => {
    const a = apV();
    expect(await guardarSoloElPaquete(PEDIDO, a, conDoce, sinRed)).toEqual({ tipo: 'sin-respuesta' });
    expect(pendienteDe(L)).toEqual({ ventaId: V1 });
    await guardarSoloElPaquete(PEDIDO, a, conDoce, vendida);
    await guardarSoloElPaquete(PEDIDO, apV(), conDoce, vendida); // y otra apertura con la venta en duda, también
    expect([mandado(vendida).ventaId]).toEqual([V1]);
    expect(pendienteDe(L)).toBeNull();
  });
  it('la venta sola sin respuesta (pero sí quedó) y luego otra vez «Vender y reservar» en esa clase: el mismo `ventaId`, nunca una segunda venta', async () => {
    // Doble toque y sin respuesta: un solo id.
    const a = apV();
    await guardarVenderYReservar({ ...PEDIDO, reformerId: 'rf4' }, a, conDoce, llena);
    expect(await guardarSoloElPaquete(PEDIDO, a, conDoce, async () => Promise.reject(new Error('red')))).toEqual({ tipo: 'sin-respuesta' });
    expect(pendienteDe(L)).toEqual({ ventaId: V1 });
    // Se reabre «Vender y reservar» (otra apertura, otros ids nacidos al montar): manda el id en duda. La venta sola sí había
    // quedado: el servidor contesta `VENTA_REPETIDA` y la hoja dice que ya había quedado, sin vender otra vez. Con un id nuevo
    // (soltar la pendiente o una llave aparte que vender y reservar no lea) el servidor haría una segunda venta.
    const repetida = vi.fn(async () => ({ ok: false as const, message: VENTA_REPETIDA }));
    const otra = nuevaApertura({ ventaId: 'v-nueva' }, () => ({ ventaId: 'v-otra' }));
    expect(await guardarVenderYReservar({ ...PEDIDO, reformerId: 'rf4' }, otra, conDoce, repetida)).toEqual({ tipo: 'ya-quedo' });
    expect((repetida.mock.calls[0] as unknown as [{ paquete: { ventaId: string } }])[0].paquete.ventaId).toBe(V1);
    expect(pendienteDe(L)).toBeNull();
  });
  it('queda pendiente ANTES de mandar (si la hoja se cierra mientras guarda, la siguiente manda el mismo id)', async () => {
    let enCamino: unknown = 'sin leer';
    await guardarSoloElPaquete(PEDIDO, apV(), conDoce, async () => {
      enCamino = pendienteDe(L);
      return { ok: true, data: {} };
    });
    expect(enCamino).toEqual({ ventaId: V1 });
  });
  it('`GENERIC_ERROR` cuenta como sin respuesta (sigue pendiente); `VENTA_REPETIDA`, ya había quedado (se suelta)', async () => {
    expect(await guardarSoloElPaquete(PEDIDO, apV(), conDoce, async () => ({ ok: false as const, message: GENERIC_ERROR }))).toEqual({ tipo: 'sin-respuesta', mensaje: GENERIC_ERROR });
    expect(pendienteDe(L)).toEqual({ ventaId: V1 });
    expect(await guardarSoloElPaquete(PEDIDO, apV(), conDoce, async () => ({ ok: false as const, message: VENTA_REPETIDA }))).toEqual({ tipo: 'ya-quedo' });
    expect(pendienteDe(L)).toBeNull();
  });
  it('si el cobro falla (sin permiso, el precio cambió) no queda nada a medias: se suelta y la hoja enseña el error', async () => {
    const sinPermiso = 'No tienes permiso para hacer esto. Pídele acceso a gerencia.';
    expect(await guardarSoloElPaquete(PEDIDO, apV(), conDoce, async () => ({ ok: false as const, message: sinPermiso }))).toEqual({ tipo: 'error', mensaje: sinPermiso });
    expect(pendienteDe(L)).toBeNull();
    expect(await guardarSoloElPaquete(PEDIDO, apV(), conDoce, async () => ({ ok: false as const, message: PRECIO_CAMBIO }))).toEqual({ tipo: 'releer', mensaje: PRECIO_CAMBIO });
    expect(pendienteDe(L)).toBeNull();
  });
});

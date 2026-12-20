import { describe, expect, it } from 'vitest';
import type { CosaPorRevisar, CosaRevisada } from '@/lib/dinero/revisar';
import { MUESTRA_YA_USADA } from '@/lib/booking/muestra';
import { MUESTRA_UNA_VEZ } from '@/lib/booking/packages';
import { cuandoDe, datosDe, revisadaDe, tarjetaDe } from '@/lib/panel/por-revisar/frases';

// La hora del dibujo: miércoles 9 de diciembre de 2026, 11:00 AM de Cancún (UTC-5).
const NOW = new Date('2026-12-09T16:00:00Z');
const cancun = (iso: string) => new Date(`${iso}-05:00`);

const VENTA = (o: Partial<NonNullable<CosaPorRevisar['venta']>> = {}): NonNullable<CosaPorRevisar['venta']> => ({
  id: 'venta-1',
  status: 'pagada',
  totalCents: 15000,
  alumna: { id: 'alumna-1', nombre: 'Regina Canul' },
  disponibleCents: 15000,
  porDevolverCents: 0,
  reembolsoPendiente: false,
  ...o,
});

function cosa(o: Partial<CosaPorRevisar>): CosaPorRevisar {
  return { id: 'cosa-1', kind: 'sin_entregar', createdAt: cancun('2026-12-09T08:14'), venta: null, pago: null, renglon: null, reembolso: null, aviso: null, ...o };
}

const AVISO = (o: Partial<NonNullable<CosaPorRevisar['aviso']>> = {}): NonNullable<CosaPorRevisar['aviso']> => ({
  id: 'aviso-1',
  eventoId: 'evt_1',
  tipo: 'cobro.pagado',
  result: 'no_cuadra',
  aplicado: false,
  nota: null,
  intentos: 1,
  recibido: cancun('2026-12-07T21:20'),
  referencia: 'ord_1',
  montoCents: 210000,
  siguienteIntento: null,
  ...o,
});

const PAGO = (o: Partial<NonNullable<CosaPorRevisar['pago']>> = {}): NonNullable<CosaPorRevisar['pago']> => ({
  id: 'pago-1',
  montoCents: 265000,
  method: 'en_linea',
  status: 'pagado',
  referencia: 'ord_2',
  excess: true,
  ...o,
});

const REEMBOLSO = (o: Partial<NonNullable<CosaPorRevisar['reembolso']>> = {}): NonNullable<CosaPorRevisar['reembolso']> => ({
  id: 'reembolso-1',
  montoCents: 145000,
  status: 'fallido',
  referencia: null,
  reintento: null,
  pedidoEn: cancun('2026-12-05T10:02'),
  ...o,
});

describe('las frases del dibujo (P16C), con el nombre de pila', () => {
  it('pagó la clase muestra, pero ya la había tomado', () => {
    const t = tarjetaDe(cosa({ kind: 'sin_entregar', venta: VENTA(), renglon: { id: 'r1', nombre: 'Clase muestra', problema: MUESTRA_UNA_VEZ } }), NOW);
    expect(t).toEqual({
      id: 'cosa-1',
      que: 'Regina pagó la clase muestra, pero ya la había tomado.',
      alumna: { id: 'alumna-1', nombre: 'Regina Canul' },
      montoCents: 15000,
      cuando: cancun('2026-12-09T08:14'),
      estado: { icono: 'banknote', frase: 'Cobrado. No se ha devuelto.' },
      ventaId: 'venta-1',
    });
  });

  it('pagó dos veces: «Sobran» con lo que hay por devolver de su venta', () => {
    const t = tarjetaDe(
      cosa({
        kind: 'pago_de_mas',
        createdAt: cancun('2026-12-08T19:42'),
        venta: VENTA({ alumna: { id: 'a2', nombre: 'Mariana Ortiz' }, totalCents: 265000, disponibleCents: 530000, porDevolverCents: 265000 }),
        pago: PAGO(),
      }),
      NOW,
    );
    expect(t?.que).toBe('Mariana pagó dos veces la misma compra.');
    expect(t?.montoCents).toBe(265000);
    expect(t?.estado).toEqual({ icono: 'banknote', frase: 'Sobran $2,650. No se han devuelto.' });
  });

  it('un pago que no reconocemos: sin alumna ni venta, el monto del aviso', () => {
    const t = tarjetaDe(cosa({ kind: 'aviso_no_cuadra', aviso: AVISO() }), NOW);
    expect(t).toEqual({
      id: 'cosa-1',
      que: 'Llegó un pago que no reconocemos.',
      alumna: null,
      montoCents: 210000,
      cuando: cancun('2026-12-07T21:20'),
      estado: { icono: 'circle-help', frase: 'Está en Conekta, sin venta.' },
      ventaId: null,
    });
  });

  it('un pago que no se pudo anotar: la hora del siguiente intento', () => {
    const t = tarjetaDe(
      cosa({
        kind: 'aviso_error',
        venta: VENTA({ alumna: { id: 'a3', nombre: 'Sofía Herrera' }, totalCents: 210000 }),
        pago: PAGO({ montoCents: 210000, excess: false }),
        aviso: AVISO({ result: 'error', recibido: cancun('2026-12-09T08:31'), siguienteIntento: cancun('2026-12-09T09:30') }),
      }),
      NOW,
    );
    expect(t?.que).toBe('Un pago no se pudo anotar. Lo seguimos intentando.');
    expect(t?.alumna?.nombre).toBe('Sofía Herrera');
    expect(t?.montoCents).toBe(210000);
    expect(t?.cuando).toEqual(cancun('2026-12-09T08:31'));
    expect(t?.estado).toEqual({ icono: 'rotate-cw', frase: 'Sin anotar. Se intenta otra vez a las 9:30 AM.' });
  });

  it('el siguiente intento a la 1: «a la 1:00 PM»', () => {
    const t = tarjetaDe(cosa({ kind: 'aviso_error', aviso: AVISO({ result: 'error', siguienteIntento: cancun('2026-12-09T13:00') }) }), NOW);
    expect(t?.estado.frase).toBe('Sin anotar. Se intenta otra vez a la 1:00 PM.');
  });

  it('no se pudo devolver el dinero', () => {
    const t = tarjetaDe(
      cosa({ kind: 'reembolso_fallido', createdAt: cancun('2026-12-08T12:30'), venta: VENTA({ alumna: { id: 'a4', nombre: 'Valeria Chan' } }), reembolso: REEMBOLSO() }),
      NOW,
    );
    expect(t?.que).toBe('No se pudo devolver el dinero a Valeria.');
    expect(t?.montoCents).toBe(145000);
    expect(t?.cuando).toEqual(cancun('2026-12-08T12:30'));
    expect(t?.estado).toEqual({ icono: 'banknote', frase: 'Sigue en la cuenta del estudio.' });
  });

  it('una devolución sin respuesta: cuándo se pidió', () => {
    const t = tarjetaDe(
      cosa({
        kind: 'reembolso_sin_respuesta',
        venta: VENTA({ alumna: { id: 'a5', nombre: 'Fernanda May' } }),
        reembolso: REEMBOLSO({ montoCents: 265000, status: 'pendiente' }),
      }),
      NOW,
    );
    expect(t?.que).toBe('La devolución de Fernanda lleva más de 3 días sin respuesta.');
    expect(t?.montoCents).toBe(265000);
    expect(t?.cuando).toEqual(cancun('2026-12-05T10:02'));
    expect(t?.estado).toEqual({ icono: 'timer', frase: 'Pedida el sábado 5. El banco no ha contestado.' });
  });

  it('pedida hace más de una semana: la fecha con su mes', () => {
    const t = tarjetaDe(
      cosa({ kind: 'reembolso_sin_respuesta', venta: VENTA(), reembolso: REEMBOLSO({ status: 'pendiente', pedidoEn: cancun('2026-11-28T10:00') }) }),
      NOW,
    );
    expect(t?.estado.frase).toBe('Pedida el 28 de noviembre. El banco no ha contestado.');
  });
});

describe('lo que el dibujo no trae da null (apartado A2) y la página no lo esconde', () => {
  it('un contracargo y un reembolso hecho desde Conekta (su estado no se puede saber en el 3b-1)', () => {
    expect(tarjetaDe(cosa({ kind: 'aviso_no_cuadra', venta: VENTA(), aviso: AVISO({ tipo: 'contracargo' }) }), NOW)).toBeNull();
    expect(tarjetaDe(cosa({ kind: 'aviso_no_cuadra', venta: VENTA(), aviso: AVISO({ tipo: 'reembolso.externo' }) }), NOW)).toBeNull();
  });

  it('un aviso que no cuadra con venta conocida (otro monto, otra referencia)', () => {
    expect(tarjetaDe(cosa({ kind: 'aviso_no_cuadra', venta: VENTA(), pago: PAGO(), aviso: AVISO() }), NOW)).toBeNull();
    expect(tarjetaDe(cosa({ kind: 'aviso_no_cuadra', pago: PAGO(), aviso: AVISO() }), NOW)).toBeNull();
  });

  it('un pago sin venta cuyo aviso ya no se puede leer (sin monto)', () => {
    expect(tarjetaDe(cosa({ kind: 'aviso_no_cuadra', aviso: AVISO({ montoCents: null }) }), NOW)).toBeNull();
  });

  it('un aviso en error que ya se anotó solo, o que el reloj ya no intenta', () => {
    expect(tarjetaDe(cosa({ kind: 'aviso_error', aviso: AVISO({ result: 'error', aplicado: true, siguienteIntento: null }) }), NOW)).toBeNull();
    expect(tarjetaDe(cosa({ kind: 'aviso_error', aviso: AVISO({ result: 'error', siguienteIntento: null }) }), NOW)).toBeNull();
  });

  it('sin entregar que no es «ya la había tomado» (el celular de otra cuenta, u otro problema)', () => {
    expect(tarjetaDe(cosa({ kind: 'sin_entregar', venta: VENTA(), renglon: { id: 'r1', nombre: 'Clase muestra', problema: MUESTRA_YA_USADA } }), NOW)).toBeNull();
    expect(tarjetaDe(cosa({ kind: 'sin_entregar', venta: VENTA(), renglon: { id: 'r1', nombre: '12 clases', problema: 'Otro' } }), NOW)).toBeNull();
  });

  it('pagó dos veces, pero ya no sobra nada por devolver', () => {
    expect(tarjetaDe(cosa({ kind: 'pago_de_mas', venta: VENTA({ porDevolverCents: 0 }), pago: PAGO() }), NOW)).toBeNull();
  });

  it('una devolución que no salió y ya se volvió a pedir', () => {
    expect(
      tarjetaDe(cosa({ kind: 'reembolso_fallido', venta: VENTA(), reembolso: REEMBOLSO({ reintento: { id: 'r2', status: 'pendiente' } }) }), NOW),
    ).toBeNull();
  });

  it('datosDe siempre da quién, cuánto y cuándo, para pintarla sin frases', () => {
    expect(datosDe(cosa({ kind: 'aviso_no_cuadra', venta: VENTA(), aviso: AVISO({ tipo: 'contracargo', montoCents: 145000 }) }))).toEqual({
      id: 'cosa-1',
      alumna: { id: 'alumna-1', nombre: 'Regina Canul' },
      montoCents: 145000,
      cuando: cancun('2026-12-07T21:20'),
      ventaId: 'venta-1',
    });
    expect(datosDe(cosa({ kind: 'aviso_no_cuadra', aviso: AVISO({ montoCents: null }) })).montoCents).toBeNull();
  });
});

describe('cuándo', () => {
  it('Hoy, Ayer, el día de la semana dentro de 7 días y la fecha larga después (hora de Cancún)', () => {
    expect(cuandoDe(cancun('2026-12-09T08:14'), NOW)).toBe('Hoy, 8:14 AM');
    expect(cuandoDe(cancun('2026-12-09T00:05'), NOW)).toBe('Hoy, 12:05 AM');
    expect(cuandoDe(cancun('2026-12-08T19:42'), NOW)).toBe('Ayer, 7:42 PM');
    expect(cuandoDe(cancun('2026-12-07T21:20'), NOW)).toBe('Lunes 7, 9:20 PM');
    expect(cuandoDe(cancun('2026-12-03T10:15'), NOW)).toBe('Jueves 3, 10:15 AM');
    expect(cuandoDe(cancun('2026-12-02T18:15'), NOW)).toBe('2 de diciembre, 6:15 PM');
    expect(cuandoDe(cancun('2026-11-28T09:48'), NOW)).toBe('28 de noviembre, 9:48 AM');
  });

  it('el día es el de Cancún, no el de UTC', () => {
    // 8 de diciembre a las 11:30 PM en Cancún: 04:30 del 9 en UTC.
    expect(cuandoDe(new Date('2026-12-09T04:30:00Z'), NOW)).toBe('Ayer, 11:30 PM');
  });

  it('de otro año, con el año', () => {
    expect(cuandoDe(cancun('2025-12-02T18:15'), NOW)).toBe('2 de diciembre de 2025, 6:15 PM');
  });
});

describe('lo ya revisado (P16H)', () => {
  const revisada = (c: CosaPorRevisar, nota: string, porNombre: string, en: Date): CosaRevisada => ({ ...c, revision: { nota, porNombre, en } });

  it('la frase de arriba, la nota y quién · cuándo', () => {
    const r = revisadaDe(
      revisada(
        cosa({
          kind: 'pago_de_mas',
          createdAt: cancun('2026-12-02T18:15'),
          venta: VENTA({ alumna: { id: 'a6', nombre: 'Paola Rivero' }, porDevolverCents: 0 }),
          pago: PAGO({ montoCents: 145000 }),
        }),
        'Se le devolvió desde Conekta el mismo día y le avisé por WhatsApp.',
        'Ximena',
        cancun('2026-12-03T10:15'),
      ),
      NOW,
    );
    expect(r).toEqual({
      id: 'cosa-1',
      que: 'Paola pagó dos veces la misma compra.',
      alumna: { id: 'a6', nombre: 'Paola Rivero' },
      montoCents: 145000,
      cuando: cancun('2026-12-02T18:15'),
      ventaId: 'venta-1',
      nota: 'Se le devolvió desde Conekta el mismo día y le avisé por WhatsApp.',
      por: 'Ximena · 3 de diciembre, 10:15 AM',
    });
  });

  it('un aviso en error que ya se anotó solo lleva su frase de arriba (lo revisado no enseña cómo está)', () => {
    const r = revisadaDe(
      revisada(
        cosa({ kind: 'aviso_error', venta: VENTA({ alumna: { id: 'a7', nombre: 'Elena Koh' } }), aviso: AVISO({ result: 'error', aplicado: true, recibido: cancun('2026-11-27T20:02') }) }),
        'Se anotó solo a la media hora. Sus clases ya están en su cuenta.',
        'Ximena',
        cancun('2026-11-28T08:40'),
      ),
      NOW,
    );
    expect(r.que).toBe('Un pago no se pudo anotar. Lo seguimos intentando.');
    expect(r.por).toBe('Ximena · 28 de noviembre, 8:40 AM');
  });

  it('el contracargo y el reembolso externo sí traen su frase de arriba dibujada', () => {
    const base = { nota: 'x', por: 'Ximena', en: cancun('2026-12-08T10:00') };
    const c = revisadaDe(revisada(cosa({ kind: 'aviso_no_cuadra', venta: VENTA({ alumna: { id: 'a8', nombre: 'Karla Sosa' } }), aviso: AVISO({ tipo: 'contracargo' }) }), base.nota, base.por, base.en), NOW);
    expect(c.que).toBe('El banco de Karla reclamó un pago.');
    const f = revisadaDe(revisada(cosa({ kind: 'aviso_no_cuadra', venta: VENTA(), aviso: AVISO({ tipo: 'reembolso.externo' }) }), base.nota, base.por, base.en), NOW);
    expect(f.que).toBe('Se devolvió dinero desde Conekta.');
  });

  it('lo que el dibujo no trae: sin frase de arriba (null), con quién, cuánto y la nota', () => {
    const r = revisadaDe(revisada(cosa({ kind: 'aviso_no_cuadra', venta: VENTA(), pago: PAGO(), aviso: AVISO() }), 'Nota', 'Ximena', cancun('2026-12-08T10:00')), NOW);
    expect(r.que).toBeNull();
    expect(r.montoCents).toBe(265000);
  });
});

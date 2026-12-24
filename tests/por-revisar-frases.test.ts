import { describe, expect, it } from 'vitest';
import type { CosaPorRevisar, CosaRevisada } from '@/lib/dinero/revisar';
import { MUESTRA_YA_USADA } from '@/lib/booking/muestra';
import { MUESTRA_UNA_VEZ } from '@/lib/booking/packages';
import { avisoDeConekta } from '@/lib/pagos/conekta-traduce';
import { NOTAS_AVISO } from '@/lib/pagos/notas-aviso';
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
  conRecibo: true,
  ...o,
});

function cosa(o: Partial<CosaPorRevisar>): CosaPorRevisar {
  return { id: 'cosa-1', kind: 'sin_entregar', createdAt: cancun('2026-12-09T08:14'), venta: null, pago: null, renglon: null, reembolso: null, aviso: null, sePuedeAnotarDevuelto: false, ...o };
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
  moneda: 'MXN',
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
  devolucionOContracargo: false,
  devueltoCents: 0,
  faltaCents: o.montoCents ?? 265000,
  ...o,
});

const RENGLON = (o: Partial<NonNullable<CosaPorRevisar['renglon']>> = {}): NonNullable<CosaPorRevisar['renglon']> => ({
  id: 'r1',
  nombre: 'Clase muestra',
  problema: MUESTRA_UNA_VEZ,
  montoCents: 15000,
  muestra: true,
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

describe('de una alumna que pidió que la borraran: «Alumna borrada», completa (visto bueno del 2026-12-22)', () => {
  const venta = (o: Partial<NonNullable<CosaPorRevisar['venta']>> = {}) => VENTA({ alumna: { id: 'a', nombre: 'Alumna borrada' }, ...o });
  it.each<[string, Partial<CosaPorRevisar>]>([
    ['Alumna borrada pagó 12 clases, pero no se le pudieron cargar.', { kind: 'sin_entregar', venta: venta(), renglon: RENGLON({ nombre: '12 clases', muestra: false }) }],
    ['Alumna borrada pagó la clase muestra, pero ya la había tomado.', { kind: 'sin_entregar', venta: venta(), renglon: RENGLON() }],
    ['Alumna borrada pagó una compra que ya se había cerrado.', { kind: 'pago_de_mas', venta: venta({ status: 'vencida' }), pago: PAGO() }],
    ['Alumna borrada pagó dos veces la misma compra.', { kind: 'pago_de_mas', venta: venta(), pago: PAGO() }],
    ['El banco de Alumna borrada reclamó un pago.', { kind: 'aviso_no_cuadra', venta: venta(), aviso: AVISO({ tipo: 'contracargo' }) }],
    ['Llegó un pago de Alumna borrada por otro monto.', { kind: 'aviso_no_cuadra', venta: venta(), aviso: AVISO({ nota: NOTAS_AVISO.monto }) }],
    ['No se pudo devolver el dinero a Alumna borrada.', { kind: 'reembolso_fallido', venta: venta(), reembolso: REEMBOLSO() }],
    ['La devolución de Alumna borrada lleva más de 3 días sin respuesta.', { kind: 'reembolso_sin_respuesta', venta: venta(), reembolso: REEMBOLSO() }],
  ])('%s', (que, o) => {
    expect(revisadaDe({ ...cosa(o), revision: { nota: '[borrado]', porNombre: 'Ximena', en: NOW } }, NOW).que).toBe(que);
  });
});

describe('las frases del dibujo (P16C), con el nombre de pila', () => {
  it('pagó la clase muestra, pero ya la había tomado', () => {
    const t = tarjetaDe(cosa({ kind: 'sin_entregar', venta: VENTA(), renglon: RENGLON() }), NOW);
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
      // A las 9:00: el siguiente intento todavía no llega (el dibujo lo pinta a las 11:00, con la hora ya pasada).
      cancun('2026-12-09T09:00'),
    );
    expect(t?.que).toBe('Un pago no se pudo anotar. Lo seguimos intentando.');
    expect(t?.alumna?.nombre).toBe('Sofía Herrera');
    expect(t?.montoCents).toBe(210000);
    expect(t?.cuando).toEqual(cancun('2026-12-09T08:31'));
    expect(t?.estado).toEqual({ icono: 'rotate-cw', frase: 'Sin anotar. Se intenta otra vez a las 9:30 AM.' });
  });

  it('el siguiente intento a la 1: «a la 1:00 PM»', () => {
    const t = tarjetaDe(cosa({ kind: 'aviso_error', aviso: AVISO({ result: 'error', siguienteIntento: cancun('2026-12-09T13:00') }) }), NOW);
    expect(t?.estado?.frase).toBe('Sin anotar. Se intenta otra vez a la 1:00 PM.');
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
    expect(t?.estado).toEqual({ icono: 'clock', frase: 'Pedida el sábado 5. El banco no ha contestado.' });
  });

  it('pedida hace más de una semana: la fecha con su mes', () => {
    const t = tarjetaDe(
      cosa({ kind: 'reembolso_sin_respuesta', venta: VENTA(), reembolso: REEMBOLSO({ status: 'pendiente', pedidoEn: cancun('2026-11-28T10:00') }) }),
      NOW,
    );
    expect(t?.estado?.frase).toBe('Pedida el 28 de noviembre. El banco no ha contestado.');
  });
});

describe('las doce frases nuevas (p16b.js, P16B; DIBUJO-s §3)', () => {
  const NOMBRE = (nombre: string) => VENTA({ alumna: { id: 'a1', nombre } });
  const noCuadra = (nota: string, o: Partial<CosaPorRevisar> = {}, aviso: Partial<NonNullable<CosaPorRevisar['aviso']>> = {}) =>
    tarjetaDe(cosa({ kind: 'aviso_no_cuadra', venta: VENTA({ totalCents: 210000 }), pago: PAGO({ montoCents: 210000, excess: false }), aviso: AVISO({ nota, ...aviso }), ...o }), NOW);

  it('monto: «Llegó un pago de Regina por otro monto.» con el monto del aviso, y el total de su compra', () => {
    const t = noCuadra(NOTAS_AVISO.monto, {}, { montoCents: 200000 });
    expect(t?.que).toBe('Llegó un pago de Regina por otro monto.');
    expect(t?.montoCents).toBe(200000);
    expect(t?.estado).toEqual({ icono: 'banknote', frase: 'Está en Conekta, sin anotar. Su compra es de $2,100.' });
  });

  it('monto: también cuando el pago no cubre la venta', () => {
    expect(noCuadra(NOTAS_AVISO.noCubre)?.que).toBe('Llegó un pago de Regina por otro monto.');
  });

  it('monto, por la moneda: la frase, pero sin monto (no es en pesos: no se pinta como pesos)', () => {
    const t = noCuadra(NOTAS_AVISO.moneda);
    expect(t?.que).toBe('Llegó un pago de Regina por otro monto.');
    expect(t?.montoCents).toBeNull();
  });

  it('noconf: «…pero Conekta no lo confirma.» · «No sabemos si se cobró. Revísalo en Conekta.»', () => {
    const t = noCuadra(NOTAS_AVISO.noConfirma, { venta: NOMBRE('Mariana Ortiz') });
    expect(t?.que).toBe('Llegó un aviso de pago de Mariana, pero Conekta no lo confirma.');
    expect(t?.estado).toEqual({ icono: 'circle-help', frase: 'No sabemos si se cobró. Revísalo en Conekta.' });
  });

  it('ref: otra referencia, o sin referencia', () => {
    const t = noCuadra(NOTAS_AVISO.otraReferencia, { venta: NOMBRE('Karla Sosa') });
    expect(t?.que).toBe('Llegó un pago de Karla con otra referencia.');
    expect(t?.estado).toEqual({ icono: 'banknote', frase: 'Está en Conekta, sin anotar en su venta.' });
    expect(noCuadra(NOTAS_AVISO.sinReferencia, { venta: NOMBRE('Karla Sosa') })?.que).toBe('Llegó un pago de Karla con otra referencia.');
  });

  it('gen: cualquier otra causa con venta (también una nota que no conocemos)', () => {
    for (const nota of [NOTAS_AVISO.resueltoAMano, 'Una causa que se sume después.', null]) {
      const t = tarjetaDe(cosa({ kind: 'aviso_no_cuadra', venta: NOMBRE('Daniela Uc'), aviso: AVISO({ nota }) }), NOW);
      expect(t?.que).toBe('Llegó un aviso de la compra de Daniela que no cuadra.');
      expect(t?.estado).toEqual({ icono: 'circle-help', frase: 'No se anotó en su venta. Revísalo en Conekta.' });
    }
  });

  it('gen: un aviso que no mete dinero (rechazo, reembolso) nunca dice «Llegó un pago», aunque su nota sea de monto o referencia', () => {
    for (const tipo of ['cobro.rechazado', 'cobro.vencido', 'cobro.en_proceso', 'reembolso.hecho', 'reembolso.fallido'] as const) {
      for (const nota of [NOTAS_AVISO.monto, NOTAS_AVISO.otraReferencia, NOTAS_AVISO.noEspera]) {
        expect(tarjetaDe(cosa({ kind: 'aviso_no_cuadra', venta: NOMBRE('Daniela Uc'), aviso: AVISO({ tipo, nota }) }), NOW)?.que).toBe(
          'Llegó un aviso de la compra de Daniela que no cuadra.',
        );
      }
    }
  });

  it('errok: el reloj ya lo aplicó', () => {
    const t = tarjetaDe(cosa({ kind: 'aviso_error', venta: NOMBRE('Sofía Herrera'), aviso: AVISO({ result: 'aplicado', aplicado: true, siguienteIntento: cancun('2026-12-09T09:30') }) }), NOW);
    expect(t?.que).toBe('Un pago tardó en anotarse. Ya quedó.');
    expect(t?.estado).toEqual({ icono: 'circle-check', frase: 'Ya está anotado en su venta.' });
  });

  it('errfin: sin aplicar y sin próximo intento (ya no cuadró, o el reloj ya no lo tiene)', () => {
    for (const aviso of [AVISO({ result: 'no_cuadra', siguienteIntento: cancun('2026-12-08T20:00') }), AVISO({ result: 'error', siguienteIntento: null })]) {
      const t = tarjetaDe(cosa({ kind: 'aviso_error', venta: NOMBRE('Elena Koh'), aviso }), NOW);
      expect(t?.que).toBe('Un pago no se pudo anotar.');
      expect(t?.estado).toEqual({ icono: 'triangle-alert', frase: 'Sin anotar, y ya no se intenta solo. Avísale a Soporte.' });
    }
  });

  it('contra2: el contracargo con venta, sin anotar', () => {
    const t = tarjetaDe(cosa({ kind: 'aviso_no_cuadra', venta: NOMBRE('Karla Sosa'), aviso: AVISO({ tipo: 'contracargo', nota: NOTAS_AVISO.contracargo }) }), NOW);
    expect(t?.que).toBe('El banco de Karla reclamó un pago.');
    expect(t?.estado).toEqual({ icono: 'landmark', frase: 'Lo retuvo el banco. No está anotado en su venta.' });
  });

  it('fuera2: la devolución desde Conekta con venta, sin anotar', () => {
    const t = tarjetaDe(cosa({ kind: 'aviso_no_cuadra', venta: NOMBRE('Daniela Uc'), aviso: AVISO({ tipo: 'reembolso.externo', nota: NOTAS_AVISO.externo }) }), NOW);
    expect(t?.que).toBe('Se devolvió dinero desde Conekta.');
    expect(t?.estado).toEqual({ icono: 'banknote', frase: 'Ya salió de la cuenta. No está anotado en su venta.' });
  });

  it('contra0: el contracargo de un pago que no se encontró, sin alumna', () => {
    const t = tarjetaDe(cosa({ kind: 'aviso_no_cuadra', aviso: AVISO({ tipo: 'contracargo', montoCents: 20000 }) }), NOW);
    expect(t?.que).toBe('Un banco reclamó un pago que no reconocemos.');
    expect(t?.alumna).toBeNull();
    expect(t?.montoCents).toBe(20000);
    expect(t?.estado).toEqual({ icono: 'landmark', frase: 'Lo retuvo el banco. No tiene venta.' });
  });

  it('fuera0: la devolución desde Conekta de un pago que no se encontró', () => {
    const t = tarjetaDe(cosa({ kind: 'aviso_no_cuadra', aviso: AVISO({ tipo: 'reembolso.externo', montoCents: 20000 }) }), NOW);
    expect(t?.que).toBe('Se devolvió dinero desde Conekta.');
    expect(t?.alumna).toBeNull();
    expect(t?.estado).toEqual({ icono: 'banknote', frase: 'Ya salió de la cuenta. No sabemos de qué venta.' });
  });

  it('sinent2: un paquete que no es la clase muestra, con el nombre del renglón y su monto', () => {
    const t = tarjetaDe(
      cosa({ kind: 'sin_entregar', venta: VENTA({ totalCents: 210000 }), renglon: RENGLON({ nombre: '12 clases', problema: 'Otro problema', montoCents: 210000, muestra: false }) }),
      NOW,
    );
    expect(t?.que).toBe('Regina pagó 12 clases, pero no se le pudieron cargar.');
    expect(t?.montoCents).toBe(210000);
    expect(t?.estado).toEqual({ icono: 'banknote', frase: 'Cobrado. No se ha devuelto.' });
  });

  it.each(['cancelada', 'vencida'] as const)('tardio: el pago de más de una compra %s (el pago tardío de T1 y M5)', (como) => {
    const t = tarjetaDe(
      cosa({ kind: 'pago_de_mas', venta: VENTA({ alumna: { id: 'a2', nombre: 'Mariana Ortiz' }, status: como, totalCents: 265000, disponibleCents: 265000, porDevolverCents: 265000 }), pago: PAGO() }),
      NOW,
    );
    expect(t?.que).toBe('Mariana pagó una compra que ya se había cerrado.');
    expect(t?.montoCents).toBe(265000);
    expect(t?.estado).toEqual({ icono: 'banknote', frase: 'Sobran $2,650. No se han devuelto.' });
  });

  it('la que no reconocemos sale también sin monto, si el aviso ya no se puede leer (sin adivinarlo)', () => {
    const t = tarjetaDe(cosa({ kind: 'aviso_no_cuadra', aviso: AVISO({ montoCents: null }) }), NOW);
    expect(t?.que).toBe('Llegó un pago que no reconocemos.');
    expect(t?.montoCents).toBeNull();
  });
});

describe('un solo monto por cosa (datosDe): la tarjeta y lo ya revisado dicen lo mismo', () => {
  const revisar = (c: CosaPorRevisar): CosaRevisada => ({ ...c, revision: { nota: 'x', porNombre: 'Ximena', en: cancun('2026-12-09T10:00') } });

  it('un aviso que no cuadra por monto: el del aviso, no el del pago', () => {
    const c = cosa({ kind: 'aviso_no_cuadra', venta: VENTA({ totalCents: 210000 }), pago: PAGO({ montoCents: 210000 }), aviso: AVISO({ montoCents: 200000, nota: NOTAS_AVISO.monto }) });
    expect(datosDe(c).montoCents).toBe(200000);
    expect(tarjetaDe(c, NOW)?.montoCents).toBe(200000);
    expect(revisadaDe(revisar(c), NOW).montoCents).toBe(200000);
  });

  // Un contracargo enseña el monto del cargo o de la orden que trae el aviso (conekta-traduce.ts: `charge.chargeback`, el del
  // cargo; `order.charged_back`, el de la orden entera). No se sabe si Conekta manda contracargos parciales: no se supone.
  const deConekta = (type: string, object: Record<string, unknown>) => {
    const a = avisoDeConekta({ id: `evt_${type}`, type, livemode: false, data: { object } });
    return AVISO({ tipo: a.tipo, referencia: a.referencia, montoCents: a.montoCents, moneda: a.moneda, nota: NOTAS_AVISO.contracargo });
  };
  const karla = VENTA({ alumna: { id: 'a8', nombre: 'Karla Sosa' } });

  it('un contracargo de un cargo (`charge.chargeback`): el monto del cargo que trae el aviso', () => {
    const aviso = deConekta('charge.chargeback', { id: 'chr_1', order_id: 'ord_1', status: 'charged_back', amount: 145000, currency: 'mxn' });
    expect(aviso.tipo).toBe('contracargo');
    const c = cosa({ kind: 'aviso_no_cuadra', venta: karla, aviso });
    expect(datosDe(c).montoCents).toBe(145000);
    expect(tarjetaDe(c, NOW)?.montoCents).toBe(145000);
    expect(revisadaDe(revisar(c), NOW).montoCents).toBe(145000);
  });

  it('un contracargo de una orden (`order.charged_back`): el monto de la orden que trae el aviso', () => {
    const aviso = deConekta('order.charged_back', { id: 'ord_1', amount: 265000, currency: 'MXN', charges: { data: [], has_more: false, total: 0 } });
    expect(aviso.tipo).toBe('contracargo');
    const c = cosa({ kind: 'aviso_no_cuadra', venta: karla, aviso });
    expect(tarjetaDe(c, NOW)?.montoCents).toBe(265000);
    expect(revisadaDe(revisar(c), NOW).montoCents).toBe(265000);
  });

  it('un aviso en error: el del aviso', () => {
    const c = cosa({ kind: 'aviso_error', venta: VENTA(), pago: PAGO({ montoCents: 210000 }), aviso: AVISO({ result: 'aplicado', aplicado: true, montoCents: 145000 }) });
    expect(tarjetaDe(c, NOW)?.montoCents).toBe(145000);
    expect(revisadaDe(revisar(c), NOW).montoCents).toBe(145000);
  });

  it('sin entregar: el monto del renglón que no se entregó, no el total de la venta', () => {
    const c = cosa({ kind: 'sin_entregar', venta: VENTA({ totalCents: 360000 }), renglon: RENGLON({ montoCents: 15000 }) });
    expect(tarjetaDe(c, NOW)?.montoCents).toBe(15000);
    expect(revisadaDe(revisar(c), NOW).montoCents).toBe(15000);
  });

  it('pago de más: el del pago; reembolso: el del reembolso', () => {
    expect(datosDe(cosa({ kind: 'pago_de_mas', venta: VENTA({ totalCents: 999900 }), pago: PAGO({ montoCents: 265000 }) })).montoCents).toBe(265000);
    expect(datosDe(cosa({ kind: 'reembolso_fallido', venta: VENTA({ totalCents: 999900 }), reembolso: REEMBOLSO({ montoCents: 145000 }) })).montoCents).toBe(145000);
  });

  it('«por otro monto» con el mismo monto que su pago (el que difería era el de la consulta): sin monto', () => {
    const c = cosa({ kind: 'aviso_no_cuadra', venta: VENTA({ totalCents: 210000 }), pago: PAGO({ montoCents: 210000 }), aviso: AVISO({ montoCents: 210000, nota: NOTAS_AVISO.monto }) });
    expect(tarjetaDe(c, NOW)?.que).toBe('Llegó un pago de Regina por otro monto.');
    expect(datosDe(c).montoCents).toBeNull();
    expect(revisadaDe(revisar(c), NOW).montoCents).toBeNull();
    // Sin su pago no se puede comparar: el del aviso.
    expect(datosDe(cosa({ kind: 'aviso_no_cuadra', venta: VENTA(), aviso: AVISO({ montoCents: 210000, nota: NOTAS_AVISO.monto }) })).montoCents).toBe(210000);
  });

  it('pago de más: «Sobran» a lo más el monto de su pago; con una devolución o un contracargo ya llegados, sin frase', () => {
    const venta = VENTA({ status: 'cancelada', totalCents: 210000, disponibleCents: 310000, porDevolverCents: 310000 });
    expect(tarjetaDe(cosa({ kind: 'pago_de_mas', venta, pago: PAGO({ montoCents: 100000 }) }), NOW)?.estado?.frase).toBe('Sobran $1,000. No se han devuelto.');
    expect(tarjetaDe(cosa({ kind: 'pago_de_mas', venta: VENTA({ porDevolverCents: 50000 }), pago: PAGO({ montoCents: 265000 }) }), NOW)?.estado?.frase).toBe('Sobran $500. No se han devuelto.');
    expect(tarjetaDe(cosa({ kind: 'pago_de_mas', venta, pago: PAGO({ devolucionOContracargo: true }) }), NOW)).toBeNull();
  });

  it('con una parte ya anotada (DIBUJO-v §3): lo que falta y lo devuelto de ese pago, y en su aviso, que ya está anotado', () => {
    const venta = VENTA({ status: 'cancelada', totalCents: 210000, disponibleCents: 320000, porDevolverCents: 320000 });
    const pago = PAGO({ montoCents: 210000, devueltoCents: 100000, faltaCents: 110000, devolucionOContracargo: true });
    const externo = AVISO({ tipo: 'reembolso.externo', montoCents: 100000 });
    const deMas = (o: Partial<CosaPorRevisar> = {}) => tarjetaDe(cosa({ kind: 'pago_de_mas', venta, pago, sePuedeAnotarDevuelto: true, ...o }), NOW)?.estado ?? null;
    const aviso = (o: Partial<CosaPorRevisar> = {}) => tarjetaDe(cosa({ kind: 'aviso_no_cuadra', venta, pago, aviso: externo, sePuedeAnotarDevuelto: true, ...o }), NOW)?.estado ?? null;
    expect(deMas()).toEqual({ icono: 'banknote', frase: 'Sobran $1,100. Ya se devolvieron $1,000.' });
    expect(aviso()).toEqual({ icono: 'banknote', frase: 'Ya está anotado. Sobran $1,100.' });
    expect(aviso({ pago: { ...pago, devueltoCents: 210000, faltaCents: 0 } })?.frase).toBe('Ya está anotado.');
    // Llegó el aviso y nada está anotado (aprobado el 2026-12-22): «No se han devuelto» junto a «Se devolvió dinero desde Conekta.»
    // se contradice; la tarjeta conserva su frase de arriba y va sin la de dinero. Sin aviso, la de siempre.
    const sinAnotar = { ...pago, devueltoCents: 0, faltaCents: 210000 };
    expect(tarjetaDe(cosa({ kind: 'pago_de_mas', venta, pago: sinAnotar, sePuedeAnotarDevuelto: true }), NOW)).toMatchObject({ que: 'Regina pagó una compra que ya se había cerrado.', montoCents: 210000, estado: null });
    expect(deMas({ pago: { ...sinAnotar, devolucionOContracargo: false } })?.frase).toBe('Sobran $2,100. No se han devuelto.');
    expect(aviso({ pago: { ...pago, devueltoCents: 0, faltaCents: 210000 } })?.frase).toBe('Ya salió de la cuenta. No está anotado en su venta.');
    // Con un contracargo de ese pago (no se puede anotar), cuánto sobra no se sabe.
    expect(deMas({ sePuedeAnotarDevuelto: false })).toBeNull();
    expect(aviso({ sePuedeAnotarDevuelto: false })).toBeNull();
  });

  it('un aviso en dólares por otro monto: la frase de «otro monto», sin monto (no se pinta como pesos)', () => {
    const c = cosa({ kind: 'aviso_no_cuadra', venta: VENTA({ totalCents: 210000 }), pago: PAGO({ montoCents: 210000 }), aviso: AVISO({ montoCents: 200000, moneda: 'USD', nota: NOTAS_AVISO.monto }) });
    expect(tarjetaDe(c, NOW)?.que).toBe('Llegó un pago de Regina por otro monto.');
    expect(datosDe(c).montoCents).toBeNull();
    expect(revisadaDe(revisar(c), NOW).montoCents).toBeNull();
  });

  it('un contracargo en dólares, sin monto', () => {
    const aviso = deConekta('charge.chargeback', { id: 'chr_2', order_id: 'ord_2', status: 'charged_back', amount: 145000, currency: 'usd' });
    expect(tarjetaDe(cosa({ kind: 'aviso_no_cuadra', venta: karla, aviso }), NOW)?.montoCents).toBeNull();
  });

  it('sin moneda en el aviso (no se sabe si son pesos): sin monto, también la devolución desde Conekta y el aviso en error', () => {
    expect(datosDe(cosa({ kind: 'aviso_no_cuadra', venta: VENTA(), aviso: AVISO({ moneda: null, nota: NOTAS_AVISO.monto }) })).montoCents).toBeNull();
    expect(datosDe(cosa({ kind: 'aviso_no_cuadra', venta: VENTA(), aviso: AVISO({ tipo: 'reembolso.externo', moneda: null }) })).montoCents).toBeNull();
    expect(datosDe(cosa({ kind: 'aviso_error', venta: VENTA(), aviso: AVISO({ result: 'error', moneda: null }) })).montoCents).toBeNull();
  });

  it('la moneda sin importar mayúsculas: «mxn» son pesos', () => {
    expect(datosDe(cosa({ kind: 'aviso_no_cuadra', aviso: AVISO({ moneda: 'mxn' }) })).montoCents).toBe(210000);
  });

  it('el aviso que no se puede leer, sin monto (no se toma el del pago)', () => {
    expect(datosDe(cosa({ kind: 'aviso_no_cuadra', venta: VENTA(), pago: PAGO(), aviso: AVISO({ montoCents: null }) })).montoCents).toBeNull();
  });
});

describe('lo que no tiene frase en ningún dibujo da null, y la página no lo esconde', () => {
  it('el siguiente intento ya pasó: no se enseña una hora pasada', () => {
    expect(tarjetaDe(cosa({ kind: 'aviso_error', aviso: AVISO({ result: 'error', siguienteIntento: cancun('2026-12-09T10:59') }) }), NOW)).toBeNull();
  });

  it('el siguiente intento es otro día: «a las 2:30 AM» sin el día confundiría', () => {
    expect(tarjetaDe(cosa({ kind: 'aviso_error', aviso: AVISO({ result: 'error', siguienteIntento: cancun('2026-12-10T02:30') }) }), NOW)).toBeNull();
  });

  it('la clase muestra que no se entregó porque su celular ya la usó con otra cuenta', () => {
    expect(tarjetaDe(cosa({ kind: 'sin_entregar', venta: VENTA(), renglon: RENGLON({ problema: MUESTRA_YA_USADA }) }), NOW)).toBeNull();
  });

  it('pagó dos veces (o una compra cerrada), pero ya no sobra nada por devolver', () => {
    expect(tarjetaDe(cosa({ kind: 'pago_de_mas', venta: VENTA({ porDevolverCents: 0 }), pago: PAGO() }), NOW)).toBeNull();
    expect(tarjetaDe(cosa({ kind: 'pago_de_mas', venta: VENTA({ status: 'cancelada', porDevolverCents: 0 }), pago: PAGO() }), NOW)).toBeNull();
  });

  it('una devolución que no salió y ya se volvió a pedir', () => {
    expect(
      tarjetaDe(cosa({ kind: 'reembolso_fallido', venta: VENTA(), reembolso: REEMBOLSO({ reintento: { id: 'r2', status: 'pendiente' } }) }), NOW),
    ).toBeNull();
  });

  it('un aviso que no mete dinero y no encontró de quién es (un rechazo, un reembolso que no conocemos, uno que no sabemos leer)', () => {
    for (const tipo of ['cobro.rechazado', 'reembolso.hecho', 'otro'] as const) {
      expect(tarjetaDe(cosa({ kind: 'aviso_no_cuadra', aviso: AVISO({ tipo }) }), NOW)).toBeNull();
    }
  });

  it('con venta pero sin alumna (sin nombre que decir)', () => {
    expect(tarjetaDe(cosa({ kind: 'aviso_no_cuadra', venta: VENTA({ alumna: null }), aviso: AVISO({ tipo: 'contracargo' }) }), NOW)).toBeNull();
    expect(tarjetaDe(cosa({ kind: 'aviso_no_cuadra', venta: VENTA({ alumna: null }), aviso: AVISO({ nota: NOTAS_AVISO.monto }) }), NOW)).toBeNull();
  });

  it('datosDe siempre da quién, cuánto y cuándo, para pintarla sin frases', () => {
    expect(datosDe(cosa({ kind: 'aviso_no_cuadra', venta: VENTA(), aviso: AVISO({ tipo: 'contracargo', montoCents: 145000 }) }))).toEqual({
      id: 'cosa-1',
      alumna: { id: 'alumna-1', nombre: 'Regina Canul' },
      montoCents: 145000,
      cuando: cancun('2026-12-07T21:20'),
      ventaId: 'venta-1',
    });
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

  it('un aviso con venta que no cuadra: su frase nueva y el monto del aviso, como en «Por revisar»', () => {
    const r = revisadaDe(revisada(cosa({ kind: 'aviso_no_cuadra', venta: VENTA(), pago: PAGO(), aviso: AVISO({ nota: NOTAS_AVISO.otraReferencia }) }), 'Nota', 'Ximena', cancun('2026-12-08T10:00')), NOW);
    expect(r.que).toBe('Llegó un pago de Regina con otra referencia.');
    expect(r.montoCents).toBe(210000);
  });

  it('lo que ningún dibujo trae: sin frase de arriba (null), con quién, cuánto y la nota', () => {
    const r = revisadaDe(revisada(cosa({ kind: 'sin_entregar', venta: VENTA(), renglon: RENGLON({ problema: MUESTRA_YA_USADA }) }), 'Nota', 'Ximena', cancun('2026-12-08T10:00')), NOW);
    expect(r.que).toBeNull();
    expect(r.montoCents).toBe(15000);
  });

  it.each(['cancelada', 'vencida'] as const)('el pago tardío de una compra cerrada (%s), también ya revisado', (como) => {
    const r = revisadaDe(
      revisada(cosa({ kind: 'pago_de_mas', venta: VENTA({ alumna: { id: 'a2', nombre: 'Mariana Ortiz' }, status: como }), pago: PAGO() }), 'Nota', 'Ximena', cancun('2026-12-08T10:00')),
      NOW,
    );
    expect(r.que).toBe('Mariana pagó una compra que ya se había cerrado.');
  });
});

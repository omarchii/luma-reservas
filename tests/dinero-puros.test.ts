import { describe, expect, it } from 'vitest';
import { FLECHAS_AVISO, FLECHAS_PAGO, FLECHAS_RECIBO, FLECHAS_REEMBOLSO, FLECHAS_VENTA, puedePasar, type Flechas } from '@/lib/dinero/estados';
import { formatoFolio } from '@/lib/dinero/folio';
import { ivaDe } from '@/lib/dinero/iva';
import { reciboSnapshotSchema } from '@/lib/dinero/recibo-esquema';

/** Todas las parejas (de, a) de la tabla: las que deja pasar deben ser exactamente las de la spec, escritas «de→a». */
function revisa<E extends string>(flechas: Flechas<E>, permitidas: string[]) {
  const estados = Object.keys(flechas) as E[];
  const pasan: string[] = [];
  for (const de of estados) for (const a of estados) if (puedePasar(flechas, de, a)) pasan.push(`${de}→${a}`);
  expect(pasan.sort()).toEqual([...permitidas].sort());
}

describe('los estados del dinero (spec §4 y §5.1): toda flecha permitida y ninguna más', () => {
  it('la venta', () => {
    expect(Object.keys(FLECHAS_VENTA).sort()).toEqual(['abierta', 'anulada', 'cancelada', 'pagada', 'vencida']);
    revisa(FLECHAS_VENTA, ['abierta→pagada', 'abierta→vencida', 'abierta→cancelada', 'vencida→pagada', 'cancelada→pagada', 'pagada→anulada']);
  });

  it('el pago', () => {
    expect(Object.keys(FLECHAS_PAGO).sort()).toEqual(['anulado', 'fallido', 'pagado', 'pendiente', 'vencido']);
    revisa(FLECHAS_PAGO, ['pendiente→pagado', 'pendiente→fallido', 'pendiente→vencido', 'fallido→pagado', 'vencido→pagado', 'pagado→anulado']);
  });

  it('el reembolso', () => {
    expect(Object.keys(FLECHAS_REEMBOLSO).sort()).toEqual(['fallido', 'hecho', 'pendiente']);
    revisa(FLECHAS_REEMBOLSO, ['pendiente→hecho', 'pendiente→fallido', 'hecho→fallido']);
  });

  it('el recibo (spec §10, «Correcciones»)', () => {
    expect(Object.keys(FLECHAS_RECIBO).sort()).toEqual(['cancelado', 'sustituido', 'vigente']);
    revisa(FLECHAS_RECIBO, ['vigente→sustituido', 'vigente→cancelado']);
  });

  it('el resultado de un aviso (spec §3.8): solo `error` cambia, al reintentarse', () => {
    expect(Object.keys(FLECHAS_AVISO).sort()).toEqual(['aplicado', 'error', 'ignorado', 'no_cuadra']);
    revisa(FLECHAS_AVISO, ['error→aplicado', 'error→no_cuadra']);
  });

  it('quedarse en el mismo estado no es pasar', () => {
    for (const t of [FLECHAS_VENTA, FLECHAS_PAGO, FLECHAS_REEMBOLSO, FLECHAS_RECIBO, FLECHAS_AVISO] as Flechas<string>[]) {
      for (const e of Object.keys(t)) expect(puedePasar(t, e, e), e).toBe(false);
    }
  });
});

describe('el IVA en enteros (spec §10, M2)', () => {
  it('$2,100 con 16 %: base $1,810.34 e IVA $289.66', () => {
    expect(ivaDe(210000, 16)).toEqual({ baseCents: 181034, ivaCents: 28966 });
    expect(ivaDe(60000, 16)).toEqual({ baseCents: 51724, ivaCents: 8276 });
  });

  it('la mitad sube: 4 centavos al 60 % dan base 2.5 → 3; 1 centavo al 100 %, 0.5 → 1', () => {
    expect(ivaDe(4, 60)).toEqual({ baseCents: 3, ivaCents: 1 });
    expect(ivaDe(1, 100)).toEqual({ baseCents: 1, ivaCents: 0 });
    expect(ivaDe(3, 100)).toEqual({ baseCents: 2, ivaCents: 1 });
  });

  it('con tasa 0 todo es base; un total de 0 da 0 y 0', () => {
    expect(ivaDe(210000, 0)).toEqual({ baseCents: 210000, ivaCents: 0 });
    expect(ivaDe(0, 16)).toEqual({ baseCents: 0, ivaCents: 0 });
  });

  it('de 0 a 5,000 centavos con 0, 8, 16 y 100 %: base + IVA = total, la base es la más cercana (la mitad sube) y nada sale negativo', () => {
    const malos: string[] = [];
    for (const tasa of [0, 8, 16, 100]) {
      const d = 100 + tasa;
      for (let t = 0; t <= 5000; t++) {
        const { baseCents: b, ivaCents: i } = ivaDe(t, tasa);
        const dif = b * d - 100 * t; // la base exacta es 100·t/d: con la mitad hacia arriba, −d/2 < dif ≤ d/2
        if (b + i !== t || i < 0 || !(dif > -d / 2 && dif <= d / 2)) malos.push(`${t} al ${tasa} %: ${b} + ${i}`);
      }
    }
    expect(malos).toEqual([]);
  });

  it('no acepta centavos con decimales ni negativos, ni una tasa fuera de 0 a 100', () => {
    expect(() => ivaDe(10.5, 16)).toThrow(RangeError);
    expect(() => ivaDe(-1, 16)).toThrow(RangeError);
    expect(() => ivaDe(100, 101)).toThrow(RangeError);
    expect(() => ivaDe(100, -1)).toThrow(RangeError);
    expect(() => ivaDe(100, 16.5)).toThrow(RangeError);
  });
});

describe('el folio (spec §10)', () => {
  it('cuatro cifras, y crece solo pasando del 9999', () => {
    expect(formatoFolio('L-', 1)).toBe('L-0001');
    expect(formatoFolio('L-', 42)).toBe('L-0042');
    expect(formatoFolio('D-', 9999)).toBe('D-9999');
    expect(formatoFolio('L-', 12345)).toBe('L-12345');
    expect(formatoFolio('LU-', 7)).toBe('LU-0007');
  });

  it('el número empieza en 1 y es entero', () => {
    expect(() => formatoFolio('L-', 0)).toThrow(RangeError);
    expect(() => formatoFolio('L-', -3)).toThrow(RangeError);
    expect(() => formatoFolio('L-', 1.5)).toThrow(RangeError);
  });
});

const sinTarjeta = { marca: null, ultimos4: null, cartera: null, meses: null };
/** Un recibo de una venta de caja de $2,100 mixta, como lo arma `emitirReciboPagoTx` y como lo arma A3 para las del 2. */
const PAGO = {
  v: 1,
  tipo: 'pago',
  folio: 'L-0042',
  fecha: '2026-11-23',
  estudio: { nombre: 'LÜMA Pilates', direccion: 'Av. Las Torres MZA.30 Lote 01, Local 1 Altos, SM.523, CP 77535, Cancún, Quintana Roo', razonSocial: null, rfc: null },
  cliente: 'Ana López',
  renglones: [{ nombre: '12 clases', listaCents: 210000, descuentoCents: 0, totalCents: 210000, cortesia: false }],
  pagos: [
    { forma: 'efectivo', montoCents: 100000, ...sinTarjeta },
    { forma: 'terminal', montoCents: 110000, ...sinTarjeta },
  ],
  iva: { modo: 'incluido', tasa: 16, baseCents: 181034, ivaCents: 28966 },
  totalCents: 210000,
};
/** Su devolución de $600 en efectivo. */
const DEVOLUCION = {
  ...PAGO,
  tipo: 'devolucion',
  folio: 'D-0007',
  devuelveDe: 'L-0042',
  pagos: [{ forma: 'efectivo', montoCents: 60000, ...sinTarjeta }],
  iva: { modo: 'incluido', tasa: 16, baseCents: 51724, ivaCents: 8276 },
  totalCents: 60000,
};
const pasa = (x: unknown) => reciboSnapshotSchema.safeParse(x).success;

describe('lo que dijo un recibo (spec §10, M11): versión 1, leída con zod', () => {
  it('un pago y una devolución bien armados se leen tal cual', () => {
    expect(reciboSnapshotSchema.parse(PAGO)).toEqual(PAGO);
    expect(reciboSnapshotSchema.parse(DEVOLUCION)).toEqual(DEVOLUCION);
  });

  it('en línea: marca, últimos 4, cartera y meses; una devolución sin recibo de origen lleva `devuelveDe` vacío', () => {
    expect(pasa({ ...PAGO, pagos: [{ forma: 'en_linea', montoCents: 210000, marca: 'visa', ultimos4: '4242', cartera: 'apple_pay', meses: 3 }] })).toBe(true);
    expect(pasa({ ...DEVOLUCION, devuelveDe: null })).toBe(true);
    expect(pasa({ ...DEVOLUCION, pagos: [{ forma: 'pasarela', montoCents: 60000, marca: 'visa', ultimos4: '4242', cartera: null, meses: null }] })).toBe(true);
  });

  it('desglosado y sin mostrar', () => {
    expect(pasa({ ...PAGO, iva: { modo: 'desglosado', tasa: 16, baseCents: 181034, ivaCents: 28966 } })).toBe(true);
    expect(pasa({ ...PAGO, iva: { modo: 'no_mostrar', tasa: 16, baseCents: null, ivaCents: null } })).toBe(true);
  });

  it.each([
    ['otra versión', { ...PAGO, v: 2 }],
    ['un día que no existe', { ...PAGO, fecha: '2026-02-30' }],
    ['un renglón cuyo total no es la lista menos el descuento', { ...PAGO, renglones: [{ nombre: '12 clases', listaCents: 210000, descuentoCents: 10000, totalCents: 210000, cortesia: false }] }],
    ['una cortesía que no va en $0', { ...PAGO, renglones: [{ nombre: '12 clases', listaCents: 210000, descuentoCents: 0, totalCents: 210000, cortesia: true }] }],
    ['pagos que no suman el total', { ...PAGO, pagos: [{ forma: 'efectivo', montoCents: 100000, ...sinTarjeta }] }],
    ['renglones que no suman el total', { ...PAGO, renglones: [{ nombre: '3 clases', listaCents: 60000, descuentoCents: 0, totalCents: 60000, cortesia: false }] }],
    ['un IVA que no es el de su total', { ...PAGO, iva: { modo: 'incluido', tasa: 16, baseCents: 181035, ivaCents: 28965 } }],
    ['sin mostrar el IVA pero con base', { ...PAGO, iva: { modo: 'no_mostrar', tasa: 16, baseCents: 181034, ivaCents: 28966 } }],
    ['un pago «a la pasarela»', { ...PAGO, pagos: [{ forma: 'pasarela', montoCents: 210000, ...sinTarjeta }] }],
    ['una devolución con dos formas', { ...DEVOLUCION, pagos: [{ forma: 'efectivo', montoCents: 30000, ...sinTarjeta }, { forma: 'terminal', montoCents: 30000, ...sinTarjeta }] }],
    ['una devolución sin `devuelveDe`', (({ devuelveDe, ...resto }) => (void devuelveDe, resto))(DEVOLUCION)],
    ['últimos 4 que no son cuatro números', { ...PAGO, pagos: [{ forma: 'en_linea', montoCents: 210000, marca: 'visa', ultimos4: '42', cartera: null, meses: null }] }],
    ['un total negativo (sin tronar en la cuenta del IVA)', { ...PAGO, totalCents: -5 }],
    ['un total tan grande que la cuenta del IVA ya no es exacta (sin tronar)', { ...PAGO, totalCents: 1e14 }],
    ['una tasa de IVA de más de 100 (sin tronar en la cuenta del IVA)', { ...PAGO, iva: { ...PAGO.iva, tasa: 101 } }],
    ['una tasa de IVA negativa (sin tronar en la cuenta del IVA)', { ...PAGO, iva: { ...PAGO.iva, tasa: -1 } }],
  ])('no pasa: %s', (_, x) => {
    expect(pasa(x)).toBe(false);
  });

  it('no hay recibo de $0: el total lo marca él mismo, no solo porque las formas y los renglones ya no suman', () => {
    // Un recibo de $0 no puede cuadrar del todo (cada forma va con más de $0); por eso se mira que el error sea del total.
    const r = reciboSnapshotSchema.safeParse({ ...PAGO, totalCents: 0 });
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.path.join('.'))).toContain('totalCents');
  });
});

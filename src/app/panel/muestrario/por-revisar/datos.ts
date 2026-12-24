import type { CosaPorRevisar, CosaRevisada } from '@/lib/dinero/revisar';
import { MUESTRA_UNA_VEZ } from '@/lib/booking/packages';
import { NOTA_DEVUELTO_FUERA } from '@/lib/dinero/devuelto-fuera';
import { NOTAS_AVISO } from '@/lib/pagos/notas-aviso';

/*
 * La escena del dibujo de «Por revisar» (`p16rev`, p16.js:17-34: P16C y P16H) y las doce frases nuevas (`p16fr`, p16b.js:
 * P16B), como las cosas que da `porRevisar` y `yaRevisadas`: pasan por las mismas frases (T3 y R1) que la página de verdad.
 * Hora fija: miércoles 9 de diciembre de 2026, 9:00 de Cancún (UTC−5). El dibujo dice las 11:00, pero con ella el siguiente
 * intento de Sofía (9:30 AM) ya habría pasado y la página no enseña una hora pasada; los «cuándo» son los mismos.
 */

export const AHORA = new Date('2026-12-09T14:00:00Z');

/** El tipo de cada cosa de la escena de `p16rev` (las cinco de «Por revisar»). */
export const TIPOS = ['sinent', 'demas', 'contra', 'nose', 'error'] as const;
/** Las doce frases nuevas, en el orden de `p16fr` (P16F de p16b.js). */
export const NUEVAS = ['monto', 'noconf', 'ref', 'gen', 'errok', 'errfin', 'contra2', 'fuera2', 'contra0', 'fuera0', 'sinent2', 'tardio'] as const;
export type Tipo = (typeof TIPOS)[number] | (typeof NUEVAS)[number];
export const TODOS_LOS_TIPOS: readonly Tipo[] = [...TIPOS, ...NUEVAS];
/** Cuáles se ven en `p16fr` (su control `cuales`). */
export const FAMILIAS = {
  todas: NUEVAS,
  cuadra: ['monto', 'noconf', 'ref', 'gen'],
  error: ['errok', 'errfin'],
  banco: ['contra2', 'fuera2', 'contra0', 'fuera0'],
  otros: ['sinent2', 'tardio'],
} as const satisfies Record<string, readonly (typeof NUEVAS)[number][]>;
export type Familia = keyof typeof FAMILIAS;

const alumna = (id: string, nombre: string) => ({ id, nombre });
const venta = (id: string, a: { id: string; nombre: string }, totalCents: number, extra: Partial<NonNullable<CosaPorRevisar['venta']>> = {}): CosaPorRevisar['venta'] => ({
  id, status: 'pagada', totalCents, alumna: a, disponibleCents: totalCents, porDevolverCents: 0, reembolsoPendiente: false, conRecibo: true, ...extra,
});
const aviso = (id: string, tipo: NonNullable<CosaPorRevisar['aviso']>['tipo'], montoCents: number, recibido: Date, extra: Partial<NonNullable<CosaPorRevisar['aviso']>> = {}): CosaPorRevisar['aviso'] => ({
  id, eventoId: `evt_${id}`, tipo, result: 'no_cuadra', aplicado: false, nota: null, intentos: 1, recibido, referencia: null, montoCents, moneda: 'MXN', siguienteIntento: null, ...extra,
});
const base = { pago: null, renglon: null, reembolso: null, aviso: null, venta: null, sePuedeAnotarDevuelto: false } as const;

/** «Regina pagó la clase muestra, pero ya la había tomado.» · $150 · Hoy, 8:14 AM. */
const sinent: CosaPorRevisar = {
  ...base, id: '00000000-0000-4000-8000-000000000a01', kind: 'sin_entregar', createdAt: new Date('2026-12-09T13:14:00Z'),
  venta: venta('v-regina', alumna('al-regina', 'Regina Canul'), 15000), renglon: { id: 'r-regina', nombre: 'Clase muestra', problema: MUESTRA_UNA_VEZ, montoCents: 15000, muestra: true },
};
/** «Mariana pagó dos veces la misma compra.» · $2,650 · Ayer, 7:42 PM · «Sobran $2,650». */
const demas: CosaPorRevisar = {
  ...base, id: '00000000-0000-4000-8000-000000000a02', kind: 'pago_de_mas', createdAt: new Date('2026-12-09T00:42:00Z'),
  venta: venta('v-mariana', alumna('al-mariana', 'Mariana Ortiz'), 265000, { disponibleCents: 530000, porDevolverCents: 265000 }),
  pago: { id: 'p-mariana', montoCents: 265000, method: 'en_linea', status: 'pagado', referencia: null, excess: true, devolucionOContracargo: false, devueltoCents: 0, faltaCents: 265000 },
};
/** «El banco de Karla reclamó un pago.» · $1,450 · Ayer, 4:05 PM · en el 3b-1 sin anotar en su venta (`contra2`, p16b.js). */
const contra: CosaPorRevisar = {
  ...base, id: '00000000-0000-4000-8000-000000000a03', kind: 'aviso_no_cuadra', createdAt: new Date('2026-12-08T21:05:00Z'),
  venta: venta('v-karla', alumna('al-karla', 'Karla Sosa'), 145000), aviso: aviso('a-karla', 'contracargo', 145000, new Date('2026-12-08T21:05:00Z')),
};
/** «Llegó un pago que no reconocemos.» · $2,100 · Lunes 7, 9:20 PM. */
const nose: CosaPorRevisar = {
  ...base, id: '00000000-0000-4000-8000-000000000a04', kind: 'aviso_no_cuadra', createdAt: new Date('2026-12-08T02:20:00Z'),
  aviso: aviso('a-nose', 'cobro.pagado', 210000, new Date('2026-12-08T02:20:00Z')),
};
/** «Un pago no se pudo anotar. Lo seguimos intentando.» · Sofía Herrera · $2,100 · Hoy, 8:31 AM · otra vez a las 9:30 AM. */
const error: CosaPorRevisar = {
  ...base, id: '00000000-0000-4000-8000-000000000a05', kind: 'aviso_error', createdAt: new Date('2026-12-09T13:31:00Z'),
  venta: venta('v-sofia', alumna('al-sofia', 'Sofía Herrera'), 210000),
  aviso: aviso('a-sofia', 'cobro.pagado', 210000, new Date('2026-12-09T13:31:00Z'), { result: 'error', siguienteIntento: new Date('2026-12-09T14:30:00Z') }),
};

const pagoEnLinea = (id: string, montoCents: number, excess = false): CosaPorRevisar['pago'] => ({ id, montoCents, method: 'en_linea', status: 'pagado', referencia: null, excess, devolucionOContracargo: false, devueltoCents: 0, faltaCents: montoCents });
const conAviso = (n: string, kind: 'aviso_no_cuadra' | 'aviso_error', recibido: string, extra: Partial<CosaPorRevisar>): CosaPorRevisar => ({
  ...base, id: `00000000-0000-4000-8000-000000000c${n}`, kind, createdAt: new Date(recibido), ...extra,
});
const regina = alumna('al-regina', 'Regina Canul');
const mariana = alumna('al-mariana', 'Mariana Ortiz');
const karla = alumna('al-karla', 'Karla Sosa');
const daniela = alumna('al-daniela', 'Daniela Uc');

/** Las doce de P16B (p16b.js:9-23), con sus nombres, montos y «cuándo». */
const NUEVAS_COSAS: Record<(typeof NUEVAS)[number], CosaPorRevisar> = {
  // «Llegó un pago de Regina por otro monto.» · $2,000 (el del aviso) · su compra es de $2,100.
  monto: conAviso('01', 'aviso_no_cuadra', '2026-12-09T13:14:00Z', {
    venta: venta('v-regina-2', regina, 210000), pago: pagoEnLinea('p-regina-2', 210000),
    aviso: aviso('a-regina-2', 'cobro.pagado', 200000, new Date('2026-12-09T13:14:00Z'), { nota: NOTAS_AVISO.monto }),
  }),
  noconf: conAviso('02', 'aviso_no_cuadra', '2026-12-09T00:42:00Z', {
    venta: venta('v-mariana-2', mariana, 265000), pago: pagoEnLinea('p-mariana-2', 265000),
    aviso: aviso('a-mariana-2', 'cobro.pagado', 265000, new Date('2026-12-09T00:42:00Z'), { nota: NOTAS_AVISO.noConfirma }),
  }),
  ref: conAviso('03', 'aviso_no_cuadra', '2026-12-08T21:05:00Z', {
    venta: venta('v-karla-2', karla, 145000), pago: pagoEnLinea('p-karla-2', 145000),
    aviso: aviso('a-karla-2', 'cobro.pagado', 145000, new Date('2026-12-08T21:05:00Z'), { nota: NOTAS_AVISO.otraReferencia }),
  }),
  // La general: cualquier otra causa (aquí, la que Gerencia ya resolvió a mano).
  gen: conAviso('04', 'aviso_no_cuadra', '2026-12-07T16:10:00Z', {
    venta: venta('v-daniela', daniela, 210000), pago: pagoEnLinea('p-daniela', 210000),
    aviso: aviso('a-daniela', 'cobro.pagado', 210000, new Date('2026-12-07T16:10:00Z'), { nota: NOTAS_AVISO.resueltoAMano }),
  }),
  errok: conAviso('05', 'aviso_error', '2026-12-09T13:31:00Z', {
    venta: venta('v-sofia-2', alumna('al-sofia', 'Sofía Herrera'), 210000), pago: pagoEnLinea('p-sofia-2', 210000),
    aviso: aviso('a-sofia-2', 'cobro.pagado', 210000, new Date('2026-12-09T13:31:00Z'), { result: 'aplicado', aplicado: true }),
  }),
  // Ya no cuadró al reintentarlo: el reloj ya no lo tiene.
  errfin: conAviso('06', 'aviso_error', '2026-12-09T01:02:00Z', {
    venta: venta('v-elena-2', alumna('al-elena', 'Elena Koh'), 145000), pago: pagoEnLinea('p-elena-2', 145000),
    aviso: aviso('a-elena-2', 'cobro.pagado', 145000, new Date('2026-12-09T01:02:00Z')),
  }),
  contra2: conAviso('07', 'aviso_no_cuadra', '2026-12-08T21:05:00Z', {
    venta: venta('v-karla-3', karla, 145000), aviso: aviso('a-karla-3', 'contracargo', 145000, new Date('2026-12-08T21:05:00Z'), { nota: NOTAS_AVISO.contracargo }),
  }),
  fuera2: conAviso('08', 'aviso_no_cuadra', '2026-12-07T16:10:00Z', {
    venta: venta('v-daniela-2', daniela, 210000), aviso: aviso('a-daniela-2', 'reembolso.externo', 210000, new Date('2026-12-07T16:10:00Z'), { nota: NOTAS_AVISO.externo }),
  }),
  contra0: conAviso('09', 'aviso_no_cuadra', '2026-12-08T02:20:00Z', { aviso: aviso('a-contra0', 'contracargo', 20000, new Date('2026-12-08T02:20:00Z'), { nota: NOTAS_AVISO.contracargo }) }),
  fuera0: conAviso('10', 'aviso_no_cuadra', '2026-12-06T18:15:00Z', { aviso: aviso('a-fuera0', 'reembolso.externo', 20000, new Date('2026-12-06T18:15:00Z'), { nota: NOTAS_AVISO.externo }) }),
  // Un paquete que no es la muestra (hoy la pasarela solo deja sin entregar la muestra: el caso queda para después).
  sinent2: {
    ...base, id: '00000000-0000-4000-8000-000000000c11', kind: 'sin_entregar', createdAt: new Date('2026-12-09T13:14:00Z'),
    venta: venta('v-regina-3', regina, 210000), renglon: { id: 'r-regina-3', nombre: '12 clases', problema: 'No se pudo cargar.', montoCents: 210000, muestra: false },
  },
  // El pago tardío de una compra que se cerró (T1): la venta quedó cancelada y todo lo que entró sobra.
  tardio: {
    ...base, id: '00000000-0000-4000-8000-000000000c12', kind: 'pago_de_mas', createdAt: new Date('2026-12-09T00:42:00Z'),
    venta: venta('v-mariana-3', mariana, 265000, { status: 'cancelada', disponibleCents: 265000, porDevolverCents: 265000 }), pago: pagoEnLinea('p-mariana-3', 265000, true),
  },
};

export const COSAS: Record<Tipo, CosaPorRevisar> = { sinent, demas, contra, nose, error, ...NUEVAS_COSAS };

const revisada = (c: CosaPorRevisar, nota: string, en: string): CosaRevisada => ({ ...c, revision: { nota, porNombre: 'Ximena', en: new Date(en) } });

/** Lo ya revisado (P16H): Paola Rivero, el pago no reconocido y Elena Koh. */
export const REVISADAS: CosaRevisada[] = [
  revisada(
    {
      ...base, id: '00000000-0000-4000-8000-000000000b01', kind: 'pago_de_mas', createdAt: new Date('2026-12-02T23:15:00Z'),
      venta: venta('v-paola', alumna('al-paola', 'Paola Rivero'), 145000), pago: { id: 'p-paola', montoCents: 145000, method: 'en_linea', status: 'pagado', referencia: null, excess: true, devolucionOContracargo: false, devueltoCents: 0, faltaCents: 145000 },
    },
    'Se le devolvió desde Conekta el mismo día y le avisé por WhatsApp.',
    '2026-12-03T15:15:00Z',
  ),
  revisada(
    { ...base, id: '00000000-0000-4000-8000-000000000b02', kind: 'aviso_no_cuadra', createdAt: new Date('2026-11-28T14:48:00Z'), aviso: aviso('a-jimena', 'cobro.pagado', 20000, new Date('2026-11-28T14:48:00Z')) },
    'Era de Jimena Cetz: pagó con la tarjeta de su mamá. Ya tiene su clase.',
    '2026-11-30T14:05:00Z',
  ),
  revisada(
    {
      ...base, id: '00000000-0000-4000-8000-000000000b03', kind: 'aviso_error', createdAt: new Date('2026-11-28T01:02:00Z'),
      venta: venta('v-elena', alumna('al-elena', 'Elena Koh'), 210000), aviso: aviso('a-elena', 'cobro.pagado', 210000, new Date('2026-11-28T01:02:00Z'), { result: 'error', aplicado: true }),
    },
    'Se anotó solo a la media hora. Sus clases ya están en su cuenta.',
    '2026-11-28T13:40:00Z',
  ),
];

/**
 * La que ningún dibujo trae en palabras (`queDe` da null: un pago de más del que ya no se lee su pago): sin título y, en «Por
 * revisar», sin frase. Solo con `mas=sintitulo`, para medir que sigue alineada junto a las demás.
 */
export const SIN_TITULO: CosaPorRevisar = {
  ...base, id: '00000000-0000-4000-8000-000000000e01', kind: 'pago_de_mas', createdAt: new Date('2026-12-08T21:05:00Z'),
  venta: venta('v-sintitulo', karla, 145000),
};
export const SIN_TITULO_REVISADA = revisada(SIN_TITULO, 'Se anotó solo.', '2026-12-09T13:40:00Z');

/** La nota escrita del dibujo (P16N) y la que no cabe (p16hoja, «larga»). */
export const NOTA = 'Se le devolvió desde Conekta. Ya le avisé por WhatsApp.';
export const NOTA_LARGA =
  `${NOTA} Primero hablé con ella por teléfono y me dijo que prefería que se lo regresáramos a su tarjeta y no en efectivo; lo pedí en el panel de Conekta el mismo día en la tarde y el banco dijo que tarda de cinco a diez días hábiles en verse en su estado de cuenta.`;

/*
 * «Ya se devolvió» (dibujo aprobado el 2026-12-22, 1797934498-7a96: `p16dv`, p16d.js), con sus controles `lista`, `paso` y
 * `antes`: Mariana Ortiz pagó de más $2,100. `a` es el cobro de más; `b`, el aviso «Se devolvió dinero desde Conekta.» del
 * mismo pago. Como en el sistema, solo se anota en una compra que se cerró: la frase de arriba de `a` es la de `tardio`, y no
 * «pagó dos veces» como en el dibujo.
 */
export const LISTAS_DEVUELTO = ['dos', 'una', 'aviso', 'varias', 'hechas'] as const;
export const PASOS_DEVUELTO = ['cerrada', 'abre', 'guardando', 'sindev', 'proceso', 'nocontesta', 'nocuadra', 'sinred', 'otra', 'ido', 'listo', 'parcial', 'revise'] as const;
export type ListaDevuelto = (typeof LISTAS_DEVUELTO)[number];
export type PasoDevuelto = (typeof PASOS_DEVUELTO)[number];
export const ID_DEVUELTO = { a: '00000000-0000-4000-8000-000000000d01', b: '00000000-0000-4000-8000-000000000d02' } as const;
const DE_MAS = 210000;

/** Las cosas de la escena y lo que falta de ese pago (`faltaCents`: 0 cierra las dos tarjetas). */
export function escenaDevuelto(lista: ListaDevuelto, paso: PasoDevuelto, antes: 'no' | 'parte'): { cosas: CosaPorRevisar[]; revisadas: CosaRevisada[]; faltaCents: number } {
  // Lo ya anotado al abrir: nada, $1,000 o todo (el aviso llegó tarde); «parcial» anota $1,000 (o $600 más) y «listo», lo que falta.
  const ya = lista === 'aviso' ? DE_MAS : antes === 'parte' ? 100000 : 0;
  const devueltoCents = paso === 'listo' ? DE_MAS : paso === 'parcial' && ya < DE_MAS ? ya + (ya ? 60000 : 100000) : ya;
  const faltaCents = DE_MAS - devueltoCents;
  const conAvisoLlegado = lista !== 'una';
  const comun = {
    ...base,
    venta: venta('v-mariana-d', mariana, DE_MAS, { status: 'cancelada', disponibleCents: faltaCents, porDevolverCents: faltaCents, conRecibo: false }),
    pago: { id: 'p-mariana-d', montoCents: DE_MAS, method: 'en_linea', status: 'pagado', referencia: null, excess: true, devolucionOContracargo: conAvisoLlegado, devueltoCents, faltaCents },
    sePuedeAnotarDevuelto: true,
  } as const satisfies Partial<CosaPorRevisar>;
  const a: CosaPorRevisar = { ...comun, id: ID_DEVUELTO.a, kind: 'pago_de_mas', createdAt: new Date('2026-12-09T00:42:00Z') };
  const llego = new Date('2026-12-09T13:20:00Z');
  const montoAviso = lista !== 'aviso' && devueltoCents > 0 && lista !== 'hechas' ? 100000 : DE_MAS;
  const b: CosaPorRevisar = { ...comun, id: ID_DEVUELTO.b, kind: 'aviso_no_cuadra', createdAt: llego, aviso: aviso('a-mariana-d', 'reembolso.externo', montoAviso, llego, { nota: NOTAS_AVISO.externo }) };
  const cosas = { dos: [a, b], una: [a], aviso: [b], varias: [sinent, a, b, contra, nose], hechas: [] }[lista];
  const revisadas = lista === 'hechas' ? [a, b].map((c) => revisada({ ...c, sePuedeAnotarDevuelto: false }, NOTA_DEVUELTO_FUERA, '2026-12-09T13:52:00Z')) : [];
  return { cosas, revisadas, faltaCents };
}

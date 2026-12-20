import type { CosaPorRevisar, CosaRevisada } from '@/lib/dinero/revisar';
import { MUESTRA_UNA_VEZ } from '@/lib/booking/packages';

/*
 * La escena del dibujo de «Por revisar» (`p16rev`, p16.js:17-34: P16C y P16H), como las cosas que da `porRevisar` y
 * `yaRevisadas`: pasan por las mismas frases (T3) que la página de verdad. Hora fija del dibujo: miércoles 9 de diciembre
 * de 2026, 11:00 de Cancún (UTC−5).
 */

export const AHORA = new Date('2026-12-09T16:00:00Z');

/** El tipo de cada cosa en los controles del muestrario (los de `p16rev`). */
export const TIPOS = ['sinent', 'demas', 'contra', 'nose', 'error'] as const;
export type Tipo = (typeof TIPOS)[number];

const alumna = (id: string, nombre: string) => ({ id, nombre });
const venta = (id: string, a: { id: string; nombre: string }, totalCents: number, extra: Partial<NonNullable<CosaPorRevisar['venta']>> = {}): CosaPorRevisar['venta'] => ({
  id, status: 'pagada', totalCents, alumna: a, disponibleCents: totalCents, porDevolverCents: 0, reembolsoPendiente: false, ...extra,
});
const aviso = (id: string, tipo: NonNullable<CosaPorRevisar['aviso']>['tipo'], montoCents: number, recibido: Date, extra: Partial<NonNullable<CosaPorRevisar['aviso']>> = {}): CosaPorRevisar['aviso'] => ({
  id, eventoId: `evt_${id}`, tipo, result: 'no_cuadra', aplicado: false, nota: null, intentos: 1, recibido, referencia: null, montoCents, siguienteIntento: null, ...extra,
});
const base = { pago: null, renglon: null, reembolso: null, aviso: null, venta: null } as const;

/** «Regina pagó la clase muestra, pero ya la había tomado.» · $150 · Hoy, 8:14 AM. */
const sinent: CosaPorRevisar = {
  ...base, id: '00000000-0000-4000-8000-000000000a01', kind: 'sin_entregar', createdAt: new Date('2026-12-09T13:14:00Z'),
  venta: venta('v-regina', alumna('al-regina', 'Regina Canul'), 15000), renglon: { id: 'r-regina', nombre: 'Clase muestra', problema: MUESTRA_UNA_VEZ },
};
/** «Mariana pagó dos veces la misma compra.» · $2,650 · Ayer, 7:42 PM · «Sobran $2,650». */
const demas: CosaPorRevisar = {
  ...base, id: '00000000-0000-4000-8000-000000000a02', kind: 'pago_de_mas', createdAt: new Date('2026-12-09T00:42:00Z'),
  venta: venta('v-mariana', alumna('al-mariana', 'Mariana Ortiz'), 265000, { disponibleCents: 530000, porDevolverCents: 265000 }),
  pago: { id: 'p-mariana', montoCents: 265000, method: 'en_linea', status: 'pagado', referencia: null, excess: true },
};
/** El banco de Karla reclamó un pago · $1,450 · Ayer, 4:05 PM. Hoy sin frases (A2): se pinta con quién, cuánto y cuándo. */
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

export const COSAS: Record<Tipo, CosaPorRevisar> = { sinent, demas, contra, nose, error };

const revisada = (c: CosaPorRevisar, nota: string, en: string): CosaRevisada => ({ ...c, revision: { nota, porNombre: 'Ximena', en: new Date(en) } });

/** Lo ya revisado (P16H): Paola Rivero, el pago no reconocido y Elena Koh. */
export const REVISADAS: CosaRevisada[] = [
  revisada(
    {
      ...base, id: '00000000-0000-4000-8000-000000000b01', kind: 'pago_de_mas', createdAt: new Date('2026-12-02T23:15:00Z'),
      venta: venta('v-paola', alumna('al-paola', 'Paola Rivero'), 145000), pago: { id: 'p-paola', montoCents: 145000, method: 'en_linea', status: 'pagado', referencia: null, excess: true },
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

/** La nota escrita del dibujo (P16N) y la que no cabe (p16hoja, «larga»). */
export const NOTA = 'Se le devolvió desde Conekta. Ya le avisé por WhatsApp.';
export const NOTA_LARGA =
  `${NOTA} Primero hablé con ella por teléfono y me dijo que prefería que se lo regresáramos a su tarjeta y no en efectivo; lo pedí en el panel de Conekta el mismo día en la tarde y el banco dijo que tarda de cinco a diez días hábiles en verse en su estado de cuenta.`;

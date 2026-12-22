import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }), usePathname: () => '/', useSearchParams: () => new URLSearchParams() }));
vi.mock('@/app/alumna/_acciones/horario', () => ({ reservarAction: vi.fn(), markNoClassesNoticeAction: vi.fn() }));
vi.mock('@/app/alumna/_acciones/compra', () => ({ empezarCompraAccion: vi.fn(), revisarCompraAccion: vi.fn() }));
vi.mock('@base-ui/react/dialog', () => {
  const P = ({ children, className, 'aria-label': label }: { children?: React.ReactNode; className?: string; 'aria-label'?: string }) => (
    <div className={className} aria-label={label}>
      {children}
    </div>
  );
  return { Dialog: { Root: P, Portal: P, Backdrop: () => null, Popup: P, Close: P, Title: P, Description: P } };
});

import { DayList } from '@/components/alumna/horario/day-list';
import { PaquetesElige } from '@/components/alumna/paquetes/elige';
import { PlanesLista } from '@/components/alumna/paquetes/planes-lista';
import { LugarCuerpo, type useReservar } from '@/components/alumna/reservar/lugar-panel';
import { SinClasesAviso } from '@/components/alumna/reservar/sin-clases';
import type { Clase, Credit, NoCreditReason } from '@/lib/alumna/clase';
import type { ClassView, CoachView, DayView } from '@/lib/alumna/horario';
import { planFrom } from '@/lib/alumna/precios';

/*
 * Con «Cobrar en línea» apagado, cada pantalla que toca T8 queda igual que antes de T8, letra por letra (D1). Las fotos de
 * texto de `__snapshots__` se sacaron del código de antes (b9cfb4f7): si una cambia, la entrada se coló con el cobro apagado.
 */

const seats = [1, 2, 3, 4, 5].map((n) => ({ id: `r${n}`, number: n, free: n !== 1 && n !== 5 }));
const CLASE = { id: 'c1', date: '2026-11-30', seats, suggestedId: 'r3', razon: null, notaLineas: ['Llega 10 minutos antes.', 'Cancela sin costo hasta 6 horas antes.'] };
const sin = (reason: NoCreditReason, label: string, href: string): Credit => ({ kind: 'sin', reason, text: `corta ${reason}`, paquetes: href === '/paquetes', frase: `larga ${reason}`, accion: { label, href } });
const CREDITOS: Record<string, Credit> = {
  ok: { kind: 'ok', line: 'Usa 1 de tus 8 clases' },
  terminado: sin('terminado', 'Ver paquetes', '/paquetes'),
  nunca: sin('nunca', 'Ver paquetes', '/paquetes'),
  vence_antes: sin('vence_antes', 'Ver paquetes', '/paquetes'),
  empieza_despues: sin('empieza_despues', 'Ver paquetes', '/paquetes'),
  pausa: sin('pausa', 'Quitar la pausa', '/mis-clases?pausa=p1'),
  ilimitado_dia: sin('ilimitado_dia', 'Ver mi reserva', '/mis-clases'),
};
const R = { seats, chosen: 'r3', choose: () => {}, tomado: false, llena: false, recien: null, sacude: 0, error: null, offline: false, pending: false, reservar: () => {} } as ReturnType<typeof useReservar>;

const coach: CoachView = { id: 'k1', name: 'Mary Tere', short: 'Mary Tere', photo: null } as unknown as CoachView;
const cls = (id: string, time: string, state: ClassView['state'], label: string, lista: ClassView['lista'] = null) =>
  ({ id, time, turno: time < '12' ? 'manana' : 'tarde', coachId: 'k1', state, label, lista, duration: 50 }) as unknown as ClassView;
const day = { date: '2026-11-30', classes: [cls('a', '08:00', 'paso', 'Ya pasó'), cls('b', '10:00', 'libre', '3 lugares'), cls('c', '18:00', 'ultimo', 'Último lugar'), cls('d', '19:00', 'llena', 'Llena', 'ofrecida'), cls('e', '20:00', 'llena', 'Llena')] } as unknown as DayView;

const plan = (id: string, name: string, priceCents: number, classes: number | null, o: { isTrial?: boolean; recommended?: boolean } = {}) =>
  planFrom({ id, key: id, name, subtitle: classes === 1 ? 'Sin compromiso' : '', priceCents, classes, validityDays: 30, isTrial: false, recommended: false, ...o });
const PLANES = [plan('m', 'Clase muestra', 15000, 1, { isTrial: true }), plan('s', 'Clase suelta', 20000, 1), plan('o', '8 clases', 145000, 8), plan('d', '12 clases', 210000, 12, { recommended: true }), plan('i', 'Ilimitado', 340000, null)];

describe('Con «Cobrar en línea» apagado, igual que antes de T8', () => {
  it.each(Object.keys(CREDITOS))('Elegir lugar: %s, en la hoja y en la columna', (k) => {
    for (const columna of [false, true]) expect(renderToStaticMarkup(<LugarCuerpo clase={{ ...CLASE, credit: CREDITOS[k] } as unknown as Clase} r={R} columna={columna} />)).toMatchSnapshot();
  });

  it('Sin clases: se le acabaron y venció', () => {
    expect(renderToStaticMarkup(<SinClasesAviso lead="Tu paquete de 8 clases se terminó." palomitas={{ total: 8, tomadas: 8 }} vencio={null} dia="2026-11-30" />)).toMatchSnapshot();
    expect(renderToStaticMarkup(<SinClasesAviso lead="Tu paquete de 8 clases venció." palomitas={null} vencio="Venció el 28 de noviembre." dia="2026-11-30" />)).toMatchSnapshot();
  });

  it('la lista del día', () => {
    const p = { day, coaches: [coach], coach: null, href: (id: string) => `/clase/${id}`, onVerTodas: () => {}, lista: true };
    expect(renderToStaticMarkup(<DayList {...p} />)).toMatchSnapshot();
    expect(renderToStaticMarkup(<DayList {...p} selectedId="b" angosta />)).toMatchSnapshot();
  });

  it('Paquetes: las tarjetas de celular y la ficha de computadora', () => {
    expect(renderToStaticMarkup(<PlanesLista plans={PLANES} />)).toMatchSnapshot();
    expect(renderToStaticMarkup(<PaquetesElige plans={PLANES} />)).toMatchSnapshot();
  });
});

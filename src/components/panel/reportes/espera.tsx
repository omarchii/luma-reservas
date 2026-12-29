'use client';

import { Clock } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { createContext, use, useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import { pisarRegreso } from '@/components/shell/use-regresar';
import { clavePeriodo, hrefReporte, leerPeriodo } from '@/lib/panel/reportes/direccion';
import { yaSeVe } from '@/lib/panel/reportes/opciones-periodo';
import { periodoDe, type Periodo, type Seleccion } from '@/lib/reportes/periodo-fechas';
import { cn } from '@/lib/utils';
import { RENGLON } from './cabeza';

/*
 * Lo que se ve entre que se escoge un periodo y contesta el servidor (ELECCIONES-REP §5; rep-s.js y rep-s.css). Next deja a
 * la vista el periodo de antes hasta que llega el nuevo; aquí se lleva cuál se pidió y cuánto lleva.
 */

/** `recien`: solo el botón dice el pedido; `tarde`, pasados 300 ms: la rueda y lo de antes atenuado; `mucho`, pasados 10 s: «Está tardando…». */
export type FaseDeEspera = 'recien' | 'tarde' | 'mucho';
const [TARDE_MS, MUCHO_MS] = [300, 10_000];

export type EnEspera = { periodo: Periodo; fase: FaseDeEspera };
type Espera = {
  /** El que se ve. */
  periodo: Periodo;
  /** El que se pidió y todavía no llega; null si no se espera nada. */
  pedido: Periodo | null;
  fase: FaseDeEspera | null;
  /** null: este mes. */
  pedir: (s: Seleccion | null) => void;
};
const Contexto = createContext<Espera | null>(null);

/** La espera de esta parte: el botón del periodo, lo que se atenúa y lo que no se puede tocar mientras tanto («Bajar a Excel»). */
export function useEsperaDePeriodo(): Espera {
  const e = use(Contexto);
  if (!e) throw new Error('Falta EsperaDePeriodo alrededor.');
  return e;
}

type Props = {
  parte: 'clases' | 'paquetes';
  periodo: Periodo;
  hoy: string;
  /** Solo el muestrario: detenida en ese momento. */
  inicial?: EnEspera;
  children: ReactNode;
};

/** Va alrededor de la página, con la cabeza y lo de abajo adentro. */
export function EsperaDePeriodo({ parte, periodo, hoy, inicial, children }: Props) {
  const router = useRouter();
  // `visto`: el que se veía al pedir. En cuanto llega algo del servidor (o de lo guardado, con Atrás) es otro objeto, y ya no
  // se espera nada. Se compara al pintar y no se borra ahí: borrarlo mientras lo nuevo viene a medias pierde las cuentas.
  const [espera, setEspera] = useState<(EnEspera & { visto: Periodo }) | null>(inicial ? { ...inicial, visto: periodo } : null);
  const va = espera?.visto === periodo && clavePeriodo(espera.periodo) !== clavePeriodo(periodo) ? espera : null;

  // Cada pedido trae su propio objeto: escoger otro empieza la cuenta de nuevo.
  const pedido = va?.periodo ?? null;
  useEffect(() => {
    if (!pedido || inicial) return;
    const pasa = (fase: FaseDeEspera) => () => setEspera((e) => (e?.periodo === pedido ? { ...e, fase } : e));
    const cuentas = [setTimeout(pasa('tarde'), TARDE_MS), setTimeout(pasa('mucho'), MUCHO_MS)];
    return () => cuentas.forEach(clearTimeout);
  }, [pedido, inicial]);

  // Atrás y Adelante sueltan lo pedido y esperan el periodo a donde van; si ya estaba guardado, llega en el acto. Se escucha una
  // sola vez: Next puede pintar lo guardado dentro del mismo `popstate`, y volver a escuchar ahí se saltaría este aviso.
  const alMoverse = useEffectEvent(() => setEspera(window.location.pathname === hrefReporte(parte, null) ? { periodo: enLaDireccion(hoy), fase: 'recien', visto: periodo } : null));
  // Al volver a la página tal como estaba (bfcache), lo que iba a medias ya no llega: también se suelta.
  useEffect(() => {
    const oye = () => alMoverse();
    const vuelve = (e: PageTransitionEvent) => e.persisted && setEspera(null);
    window.addEventListener('popstate', oye);
    window.addEventListener('pageshow', vuelve);
    return () => {
      window.removeEventListener('popstate', oye);
      window.removeEventListener('pageshow', vuelve);
    };
  }, []);

  const pedir = (s: Seleccion | null) => {
    if (yaSeVe(pedido ?? periodo, s)) return;
    // El que se ve, a media espera: Next suelta lo pedido si la dirección se vuelve a poner como está, sin pedir nada.
    if (yaSeVe(periodo, s) && window.location.pathname === hrefReporte(parte, null) && clavePeriodo(enLaDireccion(hoy)) === clavePeriodo(periodo)) {
      setEspera(null);
      window.history.replaceState(null, '', window.location.href);
      return;
    }
    const nuevo = periodoDe(s ?? { tipo: 'mes', dia: hoy }, hoy);
    setEspera(nuevo && { periodo: nuevo, fase: 'recien', visto: periodo });
    pisarRegreso();
    router.push(hrefReporte(parte, s), { scroll: false });
  };

  return <Contexto value={{ periodo, pedido, fase: va?.fase ?? null, pedir }}>{children}</Contexto>;
}

const enLaDireccion = (hoy: string) => leerPeriodo(Object.fromEntries(new URLSearchParams(window.location.search)), hoy);
/** Ya pasó del umbral: la rueda y lo de antes atenuado. */
export const yaTarda = (fase: FaseDeEspera | null) => fase !== null && fase !== 'recien';

/** Lo de abajo de la cabeza: del periodo que se ve. Atenuado se puede seguir tocando. */
export function LoDelPeriodo({ children }: { children: ReactNode }) {
  const { pedido, fase } = useEsperaDePeriodo();
  return (
    <div aria-busy={!!pedido || undefined} className={cn('flex flex-col', yaTarda(fase) && 'se-atenua')}>
      {children}
    </div>
  );
}

/** El renglón de fechas de la cabeza. «Está tardando…» no lo mueve: guarda el lugar del renglón (`data-antes`), que decide si el botón cabe a un lado. Al lector se lo dice la región fija de abajo: una que llega ya con su texto no siempre se anuncia. */
export function RenglonDelPeriodo({ children: renglon }: { children: string }) {
  const { fase } = useEsperaDePeriodo();
  return (
    <>
      {fase === 'mucho' ? (
        <p
          aria-hidden
          data-antes={renglon}
          className={cn(RENGLON, 'grid text-ink before:invisible before:content-[attr(data-antes)] before:[grid-area:1/1]')}
        >
          <span className="tardando flex items-center gap-2 self-start whitespace-nowrap [grid-area:1/1]">
            <Clock aria-hidden className="size-[1.125rem] shrink-0 text-em" strokeWidth={1.8} />
            Está tardando…
          </span>
        </p>
      ) : (
        <p className={cn(RENGLON, 'text-muted-ink', fase === 'tarde' && 'se-atenua')}>{renglon}</p>
      )}
      <p role="status" className="sr-only">
        {fase === 'mucho' ? 'Está tardando…' : yaTarda(fase) ? 'Cargando…' : ''}
      </p>
    </>
  );
}

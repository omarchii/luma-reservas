'use client';

import { Bell, CalendarDays, ChevronRight, CirclePause, CircleX, Clock, Lock, RefreshCw, Settings2, Star, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Entra } from '@/components/kit/entra';
import { avisarListo } from '@/components/panel/listo';
import { Switch } from '@/components/ui/switch';
import type { LecturaPoliticas, ReglaAjuste } from '@/lib/equipo/politicas';
import { intentar, loNuevo, textoDeFallo } from '@/lib/panel/ajustes-comun';
import { GRUPOS_SIN_DIBUJO, metasTexto, textoListo, valorTexto, type ReglaInterruptor } from '@/lib/panel/ajustes/politicas';
import { cn } from '@/lib/utils';
import { cambiarReglaAction } from '../actions';
import { HojaMetas } from './hoja-metas';
import { HojaRegla } from './hoja-regla';

/** El ícono de cada grupo: el de lucide más parecido al del dibujo (`POL`, p3-linea.js:219-235; libre-base.js). */
const ICONO_GRUPO: Readonly<Record<string, ReactNode>> = {
  reservar: <CalendarDays />,
  cancelar: <CircleX />,
  espera: <Clock />,
  ilimitado: <RefreshCw />,
  pausas: <CirclePause />,
  avisos: <Bell />,
  camino: <Star />,
  equipo: <Users />,
};

/** El renglón (b3-r, p3-linea.css:44-45): 64 de alto, 12 de espacio, 8 arriba y abajo, la línea fina arriba. */
const RENGLON = 'group relative flex min-h-16 w-full items-center gap-3 border-t border-line py-2 text-left text-ink';
/** El que se toca: foco visible y se hunde un poco al apretar (p5-v2.css:276). */
const TOCABLE =
  'outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-transform motion-safe:ease-ui motion-safe:active:scale-[.98]';

/** Al pasar el ratón, en computadora, el renglón se pinta: marfil, 3 arriba y abajo, 12 de lado, radio 16 (p5-v2.css:27-29). */
function Pinta() {
  return (
    <span
      aria-hidden
      className="absolute -inset-x-3 inset-y-[3px] rounded-[1rem] bg-background opacity-0 lg:group-hover:opacity-100 motion-safe:transition-opacity motion-safe:duration-250 motion-safe:ease-ui"
    />
  );
}
/** La flecha: secundaria; al pasar el ratón avanza 4 y pasa a carbón (p5-v2.css:22, 25). */
function Flecha({ className }: { className?: string }) {
  return (
    <ChevronRight
      aria-hidden
      className={cn(
        'relative size-[1.125rem] shrink-0 text-muted-ink lg:group-hover:translate-x-1 lg:group-hover:text-ink motion-safe:transition-[translate,color] motion-safe:duration-250 motion-safe:ease-ui',
        className,
      )}
    />
  );
}
/** El círculo del ícono (d-ci, libre-d.css:20-21): 40, marfil con línea fina, ícono de 20. */
function Circulo({ children }: { children: ReactNode }) {
  return <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-background text-ink inset-ring inset-ring-line [&>svg]:size-5 [&>svg]:stroke-[1.8]">{children}</span>;
}

type Hoja = { clave: string; abierta: boolean; n: number };
const sin = (m: Record<string, boolean>, clave: string) => Object.fromEntries(Object.entries(m).filter(([k]) => k !== clave));

/**
 * Las reglas por grupos (p9 y p10). En celular se abre un grupo a la vez («Cancelar» al llegar); en computadora van todos
 * abiertos en dos columnas que se acomodan cada una por su lado (p3-linea.css:192-193). Es CSS (`lg:`): no espera a saber
 * el ancho. Los grupos sin dibujo (`GRUPOS_SIN_DIBUJO`) no salen.
 */
export function PoliticasVista({ lectura }: { lectura: LecturaPoliticas }) {
  const router = useRouter();
  const [abierto, setAbierto] = useState<string | null>('cancelar');
  const [hoja, setHoja] = useState<Hoja | null>(null);
  // Lo que el interruptor ya enseña mientras contesta el servidor (spec 9: «cambian al instante»). Se borra con la lectura nueva.
  const [enCamino, setEnCamino] = useState<Record<string, boolean>>({});
  const [leida, setLeida] = useState(lectura);
  if (leida !== lectura) {
    setLeida(lectura);
    setEnCamino({});
  }
  const pendientes = useRef(new Set<string>());
  const puede = lectura.puedeCambiar;
  const grupos = lectura.grupos.filter((g) => !GRUPOS_SIN_DIBUJO.has(g.id));
  const reglas = grupos.flatMap((g) => g.reglas);
  const abierta = hoja ? (reglas.find((r) => r.clave === hoja.clave) ?? null) : null;
  const abrir = (clave: string) => setHoja((h) => ({ clave, abierta: true, n: (h?.n ?? 0) + 1 }));
  const cerrar = (o: boolean) => setHoja((h) => (h ? { ...h, abierta: o } : h));

  async function alternar(r: ReglaInterruptor, on: boolean) {
    if (pendientes.current.has(r.clave)) return;
    pendientes.current.add(r.clave);
    setEnCamino((m) => ({ ...m, [r.clave]: on }));
    const res = await intentar(() => cambiarReglaAction({ clave: r.clave, valor: on, marca: r.marca }));
    pendientes.current.delete(r.clave);
    if (res?.ok) {
      const { antes, regla } = res.data;
      // «Deshacer»: lo de antes con la marca nueva, por la misma acción (la 2b no tiene una aparte).
      avisarListo(textoListo(res.data), () => cambiarReglaAction({ clave: r.clave, valor: antes, marca: regla.marca }));
      return;
    }
    const nuevo = loNuevo<ReglaAjuste>(res);
    setEnCamino((m) => (nuevo?.tipo === 'interruptor' ? { ...m, [r.clave]: nuevo.valor } : sin(m, r.clave)));
    toast.error(textoDeFallo(res));
    if (nuevo) router.refresh();
  }

  return (
    <>
      {!puede ? (
        <Entra>
          {/* b3-solo (p3-linea.css:39-40): candado en tierra, 8 de espacio, 14 en letra secundaria. */}
          <p className="flex items-center gap-2 text-sm text-muted-ink">
            <Lock aria-hidden className="size-[1.125rem] shrink-0 text-em" strokeWidth={1.8} />
            Solo Gerencia las cambia.
          </p>
        </Entra>
      ) : null}
      {/* Dos columnas en computadora, 20 de espacio, sin partir una tarjeta (p3-linea.css:192-193). */}
      <div className="lg:gap-x-5 lg:[columns:2_18.75rem]">
        {grupos.map((g, i) => {
          const abre = abierto === g.id;
          const icono = ICONO_GRUPO[g.id] ?? <Settings2 />;
          return (
            <Entra key={g.id} i={i} className="mb-4 break-inside-avoid lg:mb-5">
              {/* b3-tj (p3-linea.css:41-42): 8 20, en computadora 10 24. `@container`: el valor va a la derecha desde 500. */}
              <section aria-labelledby={`grupo-${g.id}`} className="@container rounded-card bg-surface px-5 py-2 shadow-card lg:px-6 lg:py-2.5">
                {/* b3-gt (p3-linea.css:188-191): 60 de alto, 12 de espacio, título 19/1.2 en serif. */}
                <h2 id={`grupo-${g.id}`} className="font-heading text-[1.1875rem] leading-[1.2] font-normal">
                  <button
                    type="button"
                    aria-expanded={abre}
                    aria-controls={`reglas-${g.id}`}
                    onClick={() => setAbierto(abre ? null : g.id)}
                    className={cn('flex min-h-15 w-full items-center gap-3 text-left lg:hidden', TOCABLE, 'motion-safe:active:scale-[.99]')}
                  >
                    <Circulo>{icono}</Circulo>
                    <span className="min-w-0 flex-1">{g.titulo}</span>
                    <ChevronRight
                      aria-hidden
                      className={cn('size-[1.125rem] shrink-0 text-muted-ink motion-safe:transition-transform motion-safe:duration-250 motion-safe:ease-ui', abre && 'rotate-90')}
                    />
                  </button>
                  <span className="hidden min-h-15 items-center gap-3 lg:flex">
                    <Circulo>{icono}</Circulo>
                    <span className="min-w-0 flex-1">{g.titulo}</span>
                  </span>
                </h2>
                {/* Al abrirse en celular, sus renglones entran (`rise`; p5-v2.css:262). En computadora siempre se ven. */}
                <div key={abre ? 'abierto' : 'cerrado'} id={`reglas-${g.id}`} className={abre ? 'rise' : 'max-lg:hidden'}>
                  {g.reglas.map((r) => (
                    <Renglon key={r.clave} r={r} puede={puede} enCamino={enCamino[r.clave]} onAbrir={abrir} onAlternar={alternar} />
                  ))}
                </div>
              </section>
            </Entra>
          );
        })}
      </div>
      {abierta?.tipo === 'numero' && hoja ? <HojaRegla key={hoja.n} regla={abierta} open={hoja.abierta} onOpenChange={cerrar} /> : null}
      {abierta?.tipo === 'metas' && hoja ? <HojaMetas key={hoja.n} regla={abierta} open={hoja.abierta} onOpenChange={cerrar} /> : null}
    </>
  );
}

function Renglon({
  r,
  puede,
  enCamino,
  onAbrir,
  onAlternar,
}: {
  r: ReglaAjuste;
  puede: boolean;
  enCamino: boolean | undefined;
  onAbrir: (clave: string) => void;
  onAlternar: (r: ReglaInterruptor, on: boolean) => void;
}) {
  if (r.tipo === 'interruptor') {
    return (
      <div className={RENGLON}>
        <span className="min-w-0 flex-1 text-base leading-[1.3] font-medium">{r.titulo}</span>
        {/* b3-sw (p3-linea.css:57-62, de la 3d 4.5). Recepción lo ve apagado. */}
        <Switch checked={enCamino ?? r.valor} onCheckedChange={(v) => onAlternar(r, v)} disabled={!puede} aria-label={r.titulo} />
      </div>
    );
  }
  const detalle = r.tipo === 'metas' ? metasTexto(r.valor) : null;
  const valor = r.tipo === 'numero' ? valorTexto(r, r.valor) : null;
  const dentro = (
    <>
      {puede ? <Pinta /> : null}
      <span className="relative col-start-1 row-start-1 flex min-w-0 flex-1 flex-col gap-px">
        <span className="text-base leading-[1.3] font-medium">{r.titulo}</span>
        {detalle ? <span className="text-sm leading-[1.35] text-muted-ink">{detalle}</span> : null}
      </span>
      {valor ? (
        // b3-pv (p3-linea.css:256-261): debajo del título en 15/500 secundaria; con la tarjeta de 500 o más, a la derecha en 15/600 carbón.
        <strong className="relative col-start-1 row-start-2 text-[0.9375rem] font-medium whitespace-nowrap text-muted-ink @min-[31.25rem]:font-semibold @min-[31.25rem]:text-ink">
          {valor}
        </strong>
      ) : null}
      {puede ? <Flecha className="col-start-2 row-span-2 row-start-1 self-center" /> : null}
    </>
  );
  const forma = cn(RENGLON, valor && 'grid grid-cols-[minmax(0,1fr)_auto] content-center gap-x-3 gap-y-0.5 @min-[31.25rem]:flex');
  if (!puede) return <div className={forma}>{dentro}</div>;
  return (
    <button type="button" onClick={() => onAbrir(r.clave)} className={cn(forma, TOCABLE)}>
      {dentro}
    </button>
  );
}

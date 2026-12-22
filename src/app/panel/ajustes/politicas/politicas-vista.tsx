'use client';

import { Bell, Calendar, ChevronRight, CirclePause, CircleX, Clock, CreditCard, Lock, RefreshCw, Search, Settings2, Star, TriangleAlert, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState, type ReactNode } from 'react';
import { Entra } from '@/components/kit/entra';
import { avisarListo } from '@/components/panel/listo';
import { Switch } from '@/components/ui/switch';
import type { LecturaCobroEnLinea } from '@/lib/compra/ajuste-cobro';
import type { LecturaPoliticas, ReglaAjuste } from '@/lib/equipo/politicas';
import { intentar, loNuevo, refrescaSiChoca, textoDeFallo } from '@/lib/panel/ajustes-comun';
import {
  MOTIVO_TEXTO,
  RENGLON_COBRAR,
  RENGLON_COBRO,
  RENGLON_FORMAS,
  RENGLON_LUGAR,
  TITULO_GRUPO,
  formasTexto,
  minTexto,
  tocanLasFormas,
} from '@/lib/panel/ajustes/cobro-en-linea';
import { metasTexto, programadoTexto, textoListo, valorTexto, type ReglaInterruptor } from '@/lib/panel/ajustes/politicas';
import { cn } from '@/lib/utils';
import { cambiarReglaAction } from '../actions';
import { COLUMNA_TABLETA } from './columna';
import { HojaMetas } from './hoja-metas';
import { HojaRegla } from './hoja-regla';
import { HojaFormas, HojaMinutos, HojaPregunta } from './hojas-cobro';

/** El ícono de cada grupo: el de lucide más parecido al del dibujo (`POL`, p3-linea.js:219-235; libre-base.js; `cal`, liso). */
const ICONO_GRUPO: Readonly<Record<string, ReactNode>> = {
  reservar: <Calendar />,
  cancelar: <CircleX />,
  espera: <Clock />,
  ilimitado: <RefreshCw />,
  pausas: <CirclePause />,
  avisos: <Bell />,
  camino: <Star />,
  equipo: <Users />,
  seguimiento: <Search />, // la lupa (`e3-seguimiento`)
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

/** El grupo «Cobro en línea» (H9): va primero (dibujo aprobado el 2026-12-20, 1797790293-4a3b, `p16cob`, «como abre»). */
const COBRO = 'cob';

/** La hoja abierta: una regla de Políticas (`clave`) o una de «Cobro en línea» (`cobro`). */
type Hoja = { clave: string; abierta: boolean; n: number };
type HojaCobro = 'encender' | 'apagar' | 'formas' | 'cobro' | 'lugar';
const sin = <T,>(m: Record<string, T>, clave: string): Record<string, T> => Object.fromEntries(Object.entries(m).filter(([k]) => k !== clave));

/**
 * Las reglas por grupos (p9 y p10). En celular se abre un grupo a la vez («Cancelar» al llegar); en computadora van todos
 * abiertos en dos columnas que se acomodan cada una por su lado (p3-linea.css:192-193). Es CSS (`lg:`): no espera a saber
 * el ancho. «Para seguimiento» va al final, como lo trae el servidor (grupo F, `e3-seguimiento`).
 */
export function PoliticasVista({ lectura, cobro, conTerminos }: { lectura: LecturaPoliticas; cobro: LecturaCobroEnLinea; conTerminos: boolean }) {
  const router = useRouter();
  // En celular, al llegar va abierto «Cobro en línea», el primero (`ab = S.ui.pg || 'cob'`, p16b.js).
  const [abierto, setAbierto] = useState<string | null>(COBRO);
  const [hoja, setHoja] = useState<Hoja | null>(null);
  // Lo que el interruptor ya enseña mientras contesta el servidor (spec 9: «cambian al instante»). Se borra con la lectura nueva.
  const [enCamino, setEnCamino] = useState<Record<string, boolean>>({});
  const [leida, setLeida] = useState(lectura);
  if (leida !== lectura) {
    setLeida(lectura);
    setEnCamino({});
  }
  // El error de un interruptor, bajo su renglón (como el de Reformers, `vista-reformers.tsx`).
  const [errores, setErrores] = useState<Record<string, string | null>>({});
  const pendientes = useRef(new Set<string>());
  const puede = lectura.puedeCambiar;
  const grupos = lectura.grupos;
  const reglas = grupos.flatMap((g) => g.reglas);
  const abierta = hoja ? (reglas.find((r) => r.clave === hoja.clave) ?? null) : null;
  // Otra hoja no se abre mientras una sigue abierta, y cada hoja cierra solo la suya: un cierre tardío (la respuesta de
  // algo que iba en camino) no cierra otra que se abrió después.
  const abrir = (clave: string) => {
    setQuitados((q) => sin(q, clave));
    setHoja((h) => (h?.abierta ? h : { clave, abierta: true, n: (h?.n ?? 0) + 1 }));
  };
  // El cambio para otro día que se acaba de quitar, con la marca que tenía la regla: el renglón deja de decirlo sin
  // esperar la lectura nueva; si alguien guarda otro después, la marca cambia y vuelve a salir.
  const [quitados, setQuitados] = useState<Record<string, string>>({});
  const cerrarLa = (n: number) => (o: boolean) => setHoja((h) => (h && h.n === n ? { ...h, abierta: o } : h));
  const abrirCobro = (que: HojaCobro) => setHoja((h) => (h?.abierta ? h : { clave: `${COBRO}:${que}`, abierta: true, n: (h?.n ?? 0) + 1 }));
  const deCobro = hoja?.clave.startsWith(`${COBRO}:`) ? (hoja.clave.slice(COBRO.length + 1) as HojaCobro) : null;

  /** Una a la vez por interruptor: moverlo otra vez mientras contesta (también su «Deshacer») no choca con su marca. */
  async function enFila<T>(clave: string, accion: () => Promise<T>): Promise<T | null> {
    pendientes.current.add(clave);
    try {
      return await intentar(accion);
    } finally {
      pendientes.current.delete(clave);
    }
  }

  async function alternar(r: ReglaInterruptor, on: boolean) {
    if (pendientes.current.has(r.clave)) return;
    setErrores((e) => ({ ...e, [r.clave]: null }));
    setEnCamino((m) => ({ ...m, [r.clave]: on }));
    const res = await enFila(r.clave, () => cambiarReglaAction({ clave: r.clave, valor: on, marca: r.marca }));
    if (res?.ok) {
      const { antes, regla } = res.data;
      // «Deshacer»: lo de antes con la marca nueva, por la misma acción (la 2b no tiene una aparte). Si no llega, su aviso lo dice.
      // Si choca, la lista se vuelve a leer con lo de ahora (`refrescaSiChoca`).
      avisarListo(
        textoListo(res.data),
        refrescaSiChoca(
          () => router.refresh(),
          async () => (await enFila(r.clave, () => cambiarReglaAction({ clave: r.clave, valor: antes, marca: regla.marca }))) ?? { ok: false as const, message: '' },
        ),
      );
      return;
    }
    const nuevo = loNuevo<ReglaAjuste>(res);
    setEnCamino((m) => (nuevo?.tipo === 'interruptor' ? { ...m, [r.clave]: nuevo.valor } : sin(m, r.clave)));
    setErrores((e) => ({ ...e, [r.clave]: textoDeFallo(res) }));
    if (nuevo) router.refresh();
  }

  return (
    <>
      {!puede ? (
        <Entra className={COLUMNA_TABLETA}>
          {/* b3-solo (p3-linea.css:39-40): candado en tierra, 8 de espacio, 14 en letra secundaria. */}
          <p className="flex items-center gap-2 text-sm text-muted-ink">
            <Lock aria-hidden className="size-[1.125rem] shrink-0 text-em" strokeWidth={1.8} />
            Solo Gerencia las cambia.
          </p>
        </Entra>
      ) : null}
      {/* Dos columnas en computadora, 20 de espacio, sin partir una tarjeta (p3-linea.css:192-193). */}
      <div className={cn('lg:gap-x-5 lg:[columns:2_18.75rem]', COLUMNA_TABLETA)}>
        {[{ id: COBRO, titulo: TITULO_GRUPO, reglas: null }, ...grupos].map((g, i) => {
          const abre = abierto === g.id;
          const icono = g.id === COBRO ? <CreditCard /> : (ICONO_GRUPO[g.id] ?? <Settings2 />);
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
                {/* Al abrirse en celular, sus renglones entran (la de `.rise`; p5-v2.css:262). En computadora siempre se ven y
                    entran con su tarjeta: sin entrar otra vez. */}
                <div
                  key={abre ? 'abierto' : 'cerrado'}
                  id={`reglas-${g.id}`}
                  className={abre ? 'max-lg:[animation:luma-entra_0.25s_var(--e-ui)_both]' : 'max-lg:hidden'}
                >
                  {g.reglas === null ? (
                    <RenglonesCobro c={cobro} puede={puede} onAbrir={abrirCobro} />
                  ) : (
                    g.reglas.map((r) => (
                      <Renglon key={r.clave} r={r} quitado={quitados[r.clave]} puede={puede} enCamino={enCamino[r.clave]} error={errores[r.clave] ?? null} onAbrir={abrir} onAlternar={alternar} />
                    ))
                  )}
                </div>
              </section>
            </Entra>
          );
        })}
      </div>
      {abierta?.tipo === 'numero' && hoja ? (
        <HojaRegla
          key={hoja.n}
          regla={abierta}
          conTerminos={conTerminos}
          open={hoja.abierta}
          onOpenChange={cerrarLa(hoja.n)}
          onQuitado={(marca) => setQuitados((q) => ({ ...q, [abierta.clave]: marca }))}
        />
      ) : null}
      {abierta?.tipo === 'metas' && hoja ? <HojaMetas key={hoja.n} regla={abierta} open={hoja.abierta} onOpenChange={cerrarLa(hoja.n)} /> : null}
      {hoja && (deCobro === 'encender' || deCobro === 'apagar') ? (
        <HojaPregunta key={hoja.n} encender={deCobro === 'encender'} cobro={cobro.minutosCobro} lugar={cobro.minutosApartado} open={hoja.abierta} onOpenChange={cerrarLa(hoja.n)} />
      ) : null}
      {hoja && deCobro === 'formas' ? <HojaFormas key={hoja.n} hoy={cobro.formas} ofrece={cobro.ofrece} open={hoja.abierta} onOpenChange={cerrarLa(hoja.n)} /> : null}
      {hoja && (deCobro === 'cobro' || deCobro === 'lugar') ? (
        <HojaMinutos
          key={hoja.n}
          cual={deCobro}
          hoy={deCobro === 'cobro' ? cobro.minutosCobro : cobro.minutosApartado}
          otro={deCobro === 'cobro' ? cobro.minutosApartado : cobro.minutosCobro}
          open={hoja.abierta}
          onOpenChange={cerrarLa(hoja.n)}
        />
      ) : null}
    </>
  );
}

function Renglon({
  r,
  quitado,
  puede,
  enCamino,
  error,
  onAbrir,
  onAlternar,
}: {
  r: ReglaAjuste;
  quitado: string | undefined;
  puede: boolean;
  enCamino: boolean | undefined;
  error: string | null;
  onAbrir: (clave: string) => void;
  onAlternar: (r: ReglaInterruptor, on: boolean) => void;
}) {
  if (r.tipo === 'interruptor') {
    return (
      // La línea fina va en el renglón (64 con ella, `.b3-r`, p3-linea.css:44-45), no en lo que lo envuelve.
      <div>
        <div className={RENGLON}>
          <span className="min-w-0 flex-1 text-base leading-[1.3] font-medium">{r.titulo}</span>
          {/* b3-sw (p3-linea.css:57-62, de la 3d 4.5). Recepción lo ve a .45 y sin tocar, sin el candado que `ui/switch` pone
              al ir apagado (`.b3-sw[disabled]`, p3-linea.css:61; decidido el 2026-12-20): como «Cobrar en línea». */}
          <Switch
            checked={enCamino ?? r.valor}
            onCheckedChange={(v) => onAlternar(r, v)}
            readOnly={!puede}
            aria-label={r.titulo}
            className={!puede ? 'cursor-default opacity-45' : undefined}
          />
        </div>
        {/* Si no se guardó, regresa solo y el error va bajo su renglón (como en Reformers); se mece. */}
        {error ? (
          <p role="alert" className="mece -mt-1 pb-2 text-sm leading-[1.35] font-medium text-em">
            {error}
          </p>
        ) : null}
      </div>
    );
  }
  const detalle = r.tipo === 'metas' ? metasTexto(r.valor) : null;
  const valor = r.tipo === 'numero' ? valorTexto(r, r.valor) : null;
  // El cambio guardado para otro día, en gris (`.b3-pv.e3-pr`, hojas.css:124-128): con la tarjeta angosta va bajo el
  // valor (el nombre se deshace en la rejilla: `contents`); con 500 o más, bajo el nombre.
  const cambia = r.tipo === 'numero' && r.marca !== quitado ? programadoTexto(r) : null;
  const dentro = (
    <>
      {puede ? <Pinta /> : null}
      <span className={cn('relative col-start-1 row-start-1 flex min-w-0 flex-1 flex-col gap-px', cambia && '@max-[31.25rem]:contents')}>
        <span className="relative col-start-1 row-start-1 text-base leading-[1.3] font-medium">{r.titulo}</span>
        {detalle ? <span className="text-sm leading-[1.35] text-muted-ink">{detalle}</span> : null}
        {cambia ? <span className="relative col-start-1 row-start-3 text-sm leading-[1.35] text-muted-ink">{cambia}</span> : null}
      </span>
      {valor ? (
        // b3-pv (p3-linea.css:256-261): debajo del título en 15/500 secundaria; con la tarjeta de 500 o más, a la derecha en 15/600 carbón.
        <strong className="relative col-start-1 row-start-2 text-[0.9375rem] leading-[1.4] font-medium whitespace-nowrap text-muted-ink @min-[31.25rem]:font-semibold @min-[31.25rem]:text-ink">
          {valor}
        </strong>
      ) : null}
      {puede ? <Flecha className={cn('col-start-2 row-start-1 self-center', cambia ? 'row-span-3' : 'row-span-2')} /> : null}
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

/**
 * Los cuatro renglones de «Cobro en línea» (H9; `p16cob`, p16b.js, con las piezas de Políticas `b3-r`, `b3-sw` y `b3-pv`).
 * El interruptor no cambia al momento: pregunta antes de encender y de apagar (le llega a las alumnas, D-67). Si no se puede
 * encender, va apagado y sin tocar, y bajo su nombre sale el motivo (`.p16b-mo`, p16b.css:5-6: ícono de aviso de 16 en
 * tierra, 14/1.35 carbón, 6 de espacio, 3 arriba; sin caja). Encendido siempre se puede apagar. «Formas de pago» solo se toca
 * con más de una que ofrecer o ninguna elegida. Recepción lo ve sin flechas, sin motivo y con el interruptor sin tocar (sin candado).
 */
function RenglonesCobro({ c, puede, onAbrir }: { c: LecturaCobroEnLinea; puede: boolean; onAbrir: (que: HojaCobro) => void }) {
  const motivo = puede && !c.activo ? c.motivo : null;
  return (
    <>
      <div className={RENGLON}>
        <span className="flex min-w-0 flex-1 flex-col gap-px">
          <span className="text-base leading-[1.3] font-medium">{RENGLON_COBRAR}</span>
          {motivo ? (
            <span id="cobro-motivo" className="mt-[3px] flex items-start gap-1.5 text-sm leading-[1.35] text-pretty text-ink">
              <TriangleAlert aria-hidden className="mt-[1.5px] size-4 shrink-0 text-em" strokeWidth={1.8} />
              <span>{MOTIVO_TEXTO[motivo]}</span>
            </span>
          ) : null}
        </span>
        {/* Sin poder encender, y para Recepción: a .45 y sin tocar (`sw(…, no)`, p3-linea.js:38; `.b3-sw[disabled]`,
            p3-linea.css:61), sin el candado que `ui/switch` pone cuando va apagado (revisión de H9). */}
        <Switch
          checked={c.activo}
          onCheckedChange={(v) => onAbrir(v ? 'encender' : 'apagar')}
          readOnly={!puede || motivo !== null}
          aria-label={RENGLON_COBRAR}
          aria-describedby={motivo ? 'cobro-motivo' : undefined}
          className={!puede || motivo !== null ? 'cursor-default opacity-45' : undefined}
        />
      </div>
      <RenglonValor titulo={RENGLON_FORMAS} valor={formasTexto(c.formas)} onAbrir={puede && tocanLasFormas(c.ofrece, c.formas) ? () => onAbrir('formas') : null} />
      <RenglonValor titulo={RENGLON_COBRO} valor={minTexto(c.minutosCobro)} onAbrir={puede ? () => onAbrir('cobro') : null} />
      <RenglonValor titulo={RENGLON_LUGAR} valor={minTexto(c.minutosApartado)} onAbrir={puede ? () => onAbrir('lugar') : null} />
    </>
  );
}

/** Un renglón con su valor (`b3-pv`, como los números de Políticas): sin `onAbrir`, no se toca y va sin flecha. */
function RenglonValor({ titulo, valor, onAbrir }: { titulo: string; valor: string; onAbrir: (() => void) | null }) {
  const dentro = (
    <>
      {onAbrir ? <Pinta /> : null}
      <span className="relative col-start-1 row-start-1 min-w-0 flex-1 text-base leading-[1.3] font-medium">{titulo}</span>
      <strong className="relative col-start-1 row-start-2 text-[0.9375rem] leading-[1.4] font-medium whitespace-nowrap text-muted-ink @min-[31.25rem]:font-semibold @min-[31.25rem]:text-ink">
        {valor}
      </strong>
      {onAbrir ? <Flecha className="col-start-2 row-span-2 row-start-1 self-center" /> : null}
    </>
  );
  const forma = cn(RENGLON, 'grid grid-cols-[minmax(0,1fr)_auto] content-center gap-x-3 gap-y-0.5 @min-[31.25rem]:flex');
  if (!onAbrir) return <div className={forma}>{dentro}</div>;
  return (
    <button type="button" onClick={onAbrir} className={cn(forma, TOCABLE)}>
      {dentro}
    </button>
  );
}

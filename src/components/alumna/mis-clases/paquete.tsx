'use client';

import { Clock, Info, Layers2, Ticket } from 'lucide-react';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { entendidoPausaAction, retirarPausaAction } from '@/app/alumna/_acciones/mis-clases';
import { aButton } from '@/components/alumna/button';
import { AButtonError, ASinInternet } from '@/components/alumna/button-error';
import { Copo } from '@/components/alumna/copo';
import { Infinito } from '@/components/alumna/paquetes/boleto';
import { aTextLink, aTextLinkFija } from '@/components/alumna/text-link';
import { Spinner } from '@/components/publish/spinner';
import { RETIRADA_TOAST } from '@/lib/alumna/mis-clases-textos';
import type { PaqueteVista, PausaAccion } from '@/lib/alumna/mis-clases-vista';
import { cn } from '@/lib/utils';

/*
 * El paquete en Mis clases (H4, H5; `paqD`, `paqCel` y `railK` de mas-2d.js). Los valores salen de mas-2d.css:
 * `.d2-k`/`.d2-kn`/`.d2-kv` (celular), `.d2-rk`/`.d2-pp-n`/`.d2-fi`/`.pase-pie` (computadora), `.d2-pz` y `.d2-us` (la
 * pausa, centrada) y `.d2-sig` (el que espera en fila).
 */

type ConSolicitud = Extract<PausaAccion, { requestId: string }>;

/** «Retirar solicitud» y «Entendido»: lo que corre en la tarjeta. Al terminar, `refresh()` de la acción la repinta. */
function usePausaAcciones(onAviso: (texto: string | null) => void) {
  const [pendiente, setPendiente] = useState<ConSolicitud['id'] | null>(null);
  const [falla, setFalla] = useState<{ id: ConSolicitud['id']; mensaje: string | null } | null>(null);
  const [, startTransition] = useTransition();
  function correr(a: ConSolicitud) {
    // Se quita el «listo» de antes: si esta falla, no se queda abajo diciendo que todo salió bien (caso 28 de Fable del
    // 2f, repetido en Mis clases el 2026-12-05).
    onAviso(null);
    setFalla(null);
    setPendiente(a.id);
    startTransition(async () => {
      const accion = a.id === 'retirar' ? retirarPausaAction : entendidoPausaAction;
      const r = await accion({ requestId: a.requestId }).catch(() => null);
      setPendiente(null);
      if (!r) return setFalla({ id: a.id, mensaje: null });
      if (!r.ok) return setFalla({ id: a.id, mensaje: r.message });
      if (a.id === 'retirar') onAviso(RETIRADA_TOAST);
    });
  }
  return { correr, pendiente, falla };
}
type Acc = ReturnType<typeof usePausaAcciones>;

const fallaId = (v: PaqueteVista) => `pausa-falla-${v.id}`;

function Falla({ v, acc }: { v: PaqueteVista; acc: Acc }) {
  if (!acc.falla) return null;
  return acc.falla.mensaje === null ? <ASinInternet id={fallaId(v)} /> : <AButtonError id={fallaId(v)}>{acc.falla.mensaje}</AButtonError>;
}

/** «Retirando…» con su rueda (`GIRA` y `.e2-s` del dibujo). */
function Retirando({ chica }: { chica?: boolean }) {
  return (
    <>
      <Spinner className={cn('border-2 border-current/30 border-t-current', chica ? 'size-3.5' : 'size-4')} />
      Retirando…
    </>
  );
}

/** «Vence en 2 días» (`.est.ac`): el reloj y la letra en tierra. */
function Urge({ texto }: { texto: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap text-em">
      <Clock aria-hidden className="size-3.5 shrink-0" />
      {texto}
    </span>
  );
}

/** El ∞ del Ilimitado, del tamaño del número (`.d2-inf .inf`: 1.5em por .75em). */
function Numero({ v, className, infinito }: { v: PaqueteVista; className: string; infinito: string }) {
  return <b className={cn('shrink-0 font-heading font-normal', className)}>{v.num === null ? <Infinito className={infinito} /> : v.num}</b>;
}

/**
 * Las fechas de la pausa, al principio del texto (`pausaTextos`), en negritas como el dibujo (`<b class="fu">`): «del 2 al 8
 * de diciembre», «domingo 6 de diciembre». «El equipo…» (no se pudo) no lleva.
 */
const FECHAS = /^(Pediste congelar del |Sigue el |Del (?=\d)|El (?=\d))([^.]+)(\.[\s\S]*)$/;

function ConFechas({ texto }: { texto: string }) {
  const m = FECHAS.exec(texto);
  if (!m) return texto;
  return (
    <>
      {m[1]}
      <b className="font-medium text-ink">{m[2]}</b>
      {m[3]}
    </>
  );
}

/**
 * H5: el estado de la pausa (`.d2-pz .est` y su texto). «Ya la usó» (`estado: null`) va en un solo renglón con el copo
 * (`.d2-us`). Va dentro de un contenedor centrado que pone el aire entre las piezas.
 */
function PausaTexto({ v }: { v: PaqueteVista }) {
  const p = v.pausa;
  if (!p) return null;
  if (p.estado === null) {
    return (
      <p className="flex items-start justify-center gap-2 text-sm leading-[1.45] text-(--a-txt2)">
        <Copo aria-hidden className="mt-[3px] size-[18px] shrink-0 text-(--a-copo)" strokeWidth={1.5} />
        <span className="text-left">{p.texto}</span>
      </p>
    );
  }
  return (
    <>
      <span className="inline-flex items-center gap-1.5 text-sm font-medium">
        {p.icono === 'info' ? (
          <Info aria-hidden className="size-3.5 shrink-0" />
        ) : (
          <Copo aria-hidden className="size-[18px] shrink-0 text-(--a-copo)" strokeWidth={1.5} />
        )}
        {p.estado}
      </span>
      <p className="text-sm leading-[1.45] text-(--a-txt2)">
        <ConFechas texto={p.texto} />
      </p>
    </>
  );
}

/** El que espera en fila (H2, `.d2-sig`): el título y su frase, los dos de `filaTexto` (tarea 24; revisión B2). */
function Despues({ d }: { d: PaqueteVista['despues'][number] }) {
  return (
    <div className="flex items-start gap-3 border-t border-(--a-hair) pt-3 text-left">
      <Layers2 aria-hidden className="mt-0.5 size-5 shrink-0" />
      <span className="flex flex-col gap-0.5">
        <b className="font-medium">{d.titulo}</b>
        <span className="text-sm leading-[1.45] text-(--a-txt2)">{d.detalle}</span>
      </span>
    </div>
  );
}

/** El botón chico del dibujo (`.btn.xs`): 44 px de alto y 16 px a los lados. */
const XS = 'px-4';

/** Una acción de la pausa en celular (`.d2-pz-a`): ligas con su línea y botones chicos de contorno, al centro. */
function AccionCelular({ a, v, acc }: { a: PausaAccion; v: PaqueteVista; acc: Acc }) {
  const fallo = !!acc.falla && 'requestId' in a && acc.falla.id === a.id;
  switch (a.id) {
    case 'solicitud':
    case 'escribenos':
      return (
        <Link href={a.href} className={cn(aTextLink, aTextLinkFija)}>
          <span>{a.label}</span>
        </Link>
      );
    case 'quitar':
      return (
        <Link href={a.href} scroll={false} className={cn(aButton({ variant: 'outline', size: 'sm' }), XS)}>
          {a.label}
        </Link>
      );
    case 'retirar':
      return acc.pendiente === 'retirar' ? (
        <button type="button" disabled className="inline-flex min-h-11 items-center gap-2 text-sm whitespace-nowrap text-(--a-txt2)">
          <Retirando chica />
        </button>
      ) : (
        <button
          type="button"
          className={cn(aTextLink, aTextLinkFija, fallo && 'text-em')}
          disabled={acc.pendiente !== null}
          aria-describedby={fallo ? fallaId(v) : undefined}
          onClick={() => acc.correr(a)}
        >
          <span>{a.label}</span>
        </button>
      );
    case 'entendido':
      return (
        <button
          type="button"
          className={cn(aButton({ variant: 'outline', size: 'sm' }), XS, fallo && 'border-em')}
          disabled={acc.pendiente !== null}
          aria-busy={acc.pendiente === 'entendido' || undefined}
          aria-describedby={fallo ? fallaId(v) : undefined}
          onClick={() => acc.correr(a)}
        >
          {a.label}
        </button>
      );
  }
}

/**
 * Celular (H4, `paqCel` con «solo el número»): el número, «clases te quedan», «de 8 · Vence el 30 dic» y el copo
 * redondo de 44 px; «Vence en 2 días» y «Ver paquetes» en su renglón; abajo, el estado de la pausa (centrado, con sus
 * acciones) y la fila.
 */
export function PaqueteCelular({ v, onAviso }: { v: PaqueteVista; /** Con `null`, quita el aviso que haya. */ onAviso: (texto: string | null) => void }) {
  const acc = usePausaAcciones(onAviso);
  return (
    <section aria-label="Tu paquete" className="flex flex-col gap-3.5 rounded-[24px] border border-transparent bg-(--a-card) p-4 text-left shadow-(--a-card-shadow)">
      <div className="flex items-center gap-3.5">
        <Numero v={v} className="text-[52px] leading-[.9] tracking-[-.02em]" infinito="h-[30px] w-[60px]" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <b className="font-medium">{v.a}</b>
          <span className="text-sm leading-[1.45] text-(--a-txt2)">{v.sub}</span>
        </span>
        {v.congelar ? (
          <Link
            href={v.congelarHref}
            aria-label="Congelar tu paquete"
            className="grid size-11 shrink-0 place-items-center rounded-full shadow-[inset_0_0_0_1px_rgb(44_44_44/0.2)] outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-ink"
          >
            <Copo aria-hidden className="size-6 text-(--a-copo)" strokeWidth={1.3} />
          </Link>
        ) : null}
      </div>
      {v.urge || v.verPaquetes ? (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2.5">
          {v.urge ? <Urge texto={v.urge} /> : null}
          {v.verPaquetes ? (
            <Link href="/paquetes" className={cn(aButton({ size: 'sm' }), XS)}>
              Ver paquetes
            </Link>
          ) : null}
        </div>
      ) : null}
      {v.pausa ? (
        <div className="flex flex-col items-center gap-1.5 border-t border-(--a-hair) pt-3 text-center">
          <PausaTexto v={v} />
          {v.acciones.length > 0 ? (
            // `gap-2` y el `my-2` del aviso de falla: 16 px entre las acciones y el aviso (H15).
            <div className="flex flex-col items-center gap-2">
              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
                {v.acciones.map((a) => (
                  <AccionCelular key={a.id} a={a} v={v} acc={acc} />
                ))}
              </div>
              <Falla v={v} acc={acc} />
            </div>
          ) : null}
        </div>
      ) : null}
      {v.despues.map((d) => (
        <Despues key={d.titulo} d={d} />
      ))}
    </section>
  );
}

/** Una celda del pie en computadora (`.d2-rk .pase-pie button`), como el pie del boleto de Paquetes pero de 52 px. */
const CELDA =
  'flex min-h-[52px] flex-1 items-center justify-center gap-2 px-2 text-sm leading-[21px] font-medium whitespace-nowrap outline-none not-first:border-l not-first:border-(--a-hair) hover:bg-background focus-visible:bg-background focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink disabled:text-(--a-txt2) disabled:hover:bg-transparent';

/** El copo del pie (`.pase-pie .ic.copo`): 18 px y trazo de 1.5. */
const COPO_PIE = <Copo aria-hidden className="size-[18px] shrink-0 text-(--a-copo)" strokeWidth={1.5} />;

/** Una acción de la pausa en el pie de computadora. */
function AccionPie({ a, v, acc }: { a: PausaAccion; v: PaqueteVista; acc: Acc }) {
  const fallo = !!acc.falla && 'requestId' in a && acc.falla.id === a.id;
  if ('href' in a) {
    return (
      <Link href={a.href} scroll={false} className={CELDA}>
        {a.id === 'quitar' ? COPO_PIE : null}
        {a.label}
      </Link>
    );
  }
  return (
    <button
      type="button"
      className={cn(CELDA, fallo && 'text-em')}
      disabled={acc.pendiente !== null}
      aria-busy={acc.pendiente === a.id || undefined}
      aria-describedby={fallo ? fallaId(v) : undefined}
      onClick={() => acc.correr(a)}
    >
      {a.id === 'retirar' && acc.pendiente === 'retirar' ? <Retirando /> : a.label}
    </button>
  );
}

/**
 * Computadora (H4, `railK`): en la columna, el número a 88 px, una ficha por clase, «Vence en 2 días», el estado de
 * la pausa y la fila; abajo, un pie de botones como el del boleto de Paquetes («Ver paquetes», las de la pausa y
 * «Congelar»). Va sin su título: «Tu paquete» lo pone la pantalla.
 */
export function PaqueteColumna({ v, onAviso }: { v: PaqueteVista; /** Con `null`, quita el aviso que haya. */ onAviso: (texto: string | null) => void }) {
  const acc = usePausaAcciones(onAviso);
  const hayPie = v.verPaquetes || v.acciones.length > 0 || v.congelar;
  return (
    <div className="flex flex-col gap-2">
      {/* Sin nombre propio: la columna ya se llama «Tu paquete» (el `aside` y su título). */}
      <section className="flex flex-col overflow-hidden rounded-[24px] border border-transparent bg-(--a-card) shadow-(--a-card-shadow)">
        <div className="flex flex-col gap-4 px-6 pt-6 pb-[22px] text-left">
          <div className="flex items-center gap-4">
            <Numero v={v} className="text-[88px] leading-[.9] tracking-[-.03em]" infinito="h-[66px] w-[132px]" />
            <span className="flex min-w-0 flex-col gap-0.5">
              <b className="text-[18px] font-medium">{v.a}</b>
              <span className="text-sm leading-[1.45] text-(--a-txt2)">{v.subPc}</span>
              <span className="text-sm leading-[1.45] text-(--a-txt2)">{v.vence}</span>
            </span>
          </div>
          {v.fichas ? (
            <div role="img" aria-label={`${v.fichas.llenas} de ${v.fichas.de} clases`} className="flex flex-wrap gap-2">
              {Array.from({ length: v.fichas.de }, (_, i) => (
                <i key={i} className={cn('size-6 rounded-full', i < (v.fichas?.llenas ?? 0) ? 'bg-ink' : 'shadow-[inset_0_0_0_1.5px_rgb(44_44_44/0.25)]')} />
              ))}
            </div>
          ) : null}
          {v.urge ? (
            <div>
              <Urge texto={v.urge} />
            </div>
          ) : null}
          {v.pausa ? (
            <div className="flex flex-col items-center gap-1.5 border-t border-(--a-hair) pt-3 text-center">
              <PausaTexto v={v} />
            </div>
          ) : null}
          {v.despues.map((d) => (
            <Despues key={d.titulo} d={d} />
          ))}
        </div>
        {hayPie ? (
          <div className="flex border-t border-(--a-hair)">
            {v.verPaquetes ? (
              <Link href="/paquetes" className={CELDA}>
                <Ticket aria-hidden className="size-4 shrink-0" strokeWidth={1.7} />
                Ver paquetes
              </Link>
            ) : null}
            {v.acciones.map((a) => (
              <AccionPie key={a.id} a={a} v={v} acc={acc} />
            ))}
            {v.congelar ? (
              <Link href={v.congelarHref} className={CELDA}>
                {COPO_PIE}
                Congelar
              </Link>
            ) : null}
          </div>
        ) : null}
      </section>
      <Falla v={v} acc={acc} />
    </div>
  );
}

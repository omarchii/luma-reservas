'use client';

import { Clock, Info, Layers2, Ticket } from 'lucide-react';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { entendidoPausaAction, retirarPausaAction } from '@/app/alumna/_acciones/mis-clases';
import { aButton } from '@/components/alumna/button';
import { AButtonError, ASinInternet } from '@/components/alumna/button-error';
import { Copo } from '@/components/alumna/copo';
import { Infinito } from '@/components/alumna/paquetes/boleto';
import { aTextLink } from '@/components/alumna/text-link';
import { Spinner } from '@/components/publish/spinner';
import { RETIRADA_TOAST } from '@/lib/alumna/mis-clases-textos';
import { PAQUETES_DESDE_MIS, type PaqueteVista, type PausaAccion } from '@/lib/alumna/mis-clases-vista';
import { cn } from '@/lib/utils';

/*
 * El paquete en Mis clases (H4, H5; `paqD`, `paqCel` y `railK` de mas-2d.js). Los valores salen de mas-2d.css:
 * `.d2-k`/`.d2-kn`/`.d2-kv` (celular), `.d2-rk`/`.d2-pp-n`/`.d2-fi`/`.pase-pie` (computadora), `.d2-pz` y `.d2-us` (la
 * pausa) y `.d2-sig` (el que espera en fila); la tarjeta compacta de computadora y el estado de la pausa en el lugar de la
 * fecha, de la 3e (D-63).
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

/** El número (`.num`: cifras del mismo ancho) o el ∞ del Ilimitado: 60 × 30 en celular y 48 × 24 en la columna de 280. */
function Numero({ v, className, infinito }: { v: PaqueteVista; className: string; infinito: string }) {
  return <b className={cn('shrink-0 font-heading font-normal tabular-nums', className)}>{v.num === null ? <Infinito className={infinito} /> : v.num}</b>;
}

/**
 * «Vence el 30 dic» o, con el copo, «En pausa» y «En revisión» (D-63). El copo es de adorno: el lector de pantalla lee el
 * estado en palabras. Baja entero y, solo con la letra muy grande, se parte entre palabras: no se sale de la tarjeta.
 */
function Fecha({ v }: { v: PaqueteVista }) {
  if (!v.copo) return v.fecha;
  return (
    <span className="inline-flex items-center gap-[5px] align-bottom font-medium text-ink">
      <Copo aria-hidden className="size-3.5 shrink-0 text-(--a-copo)" strokeWidth={1.8} />
      {v.fecha}
    </span>
  );
}

/**
 * Las fechas de la pausa, al principio del texto (`pausaTextos`), en negritas como el dibujo (`<b class="fu">`): «domingo 6
 * de diciembre», «8 al 12 de diciembre». «El equipo…» (no se pudo) no lleva.
 */
const FECHAS = /^(Sigue el |Del (?=\d)|El (?=\d))([^.]+)(\.[\s\S]*)$/;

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

/** «Sigue el lunes 14 de diciembre.» y los demás textos de la pausa, en renglones parejos. */
function Texto({ texto, className }: { texto: string; className?: string }) {
  return (
    <p className={cn('text-sm leading-[1.45] text-balance text-(--a-txt2)', className)}>
      <ConFechas texto={texto} />
    </p>
  );
}

/**
 * H5: el estado de la pausa (`.d2-pz .est` y su texto), a la izquierda para que las tarjetas de una columna se lean igual
 * (3e). En pausa (`icono: null`), solo «Sigue el…». «Ya la usó» va en un solo renglón con el copo (`.d2-us`). Va dentro de
 * un contenedor que pone el aire entre las piezas. Si el estado baja a dos renglones, su ícono se queda con el primero.
 */
function PausaTexto({ v }: { v: PaqueteVista }) {
  const p = v.pausa;
  if (!p) return null;
  if (p.icono === null) return <Texto texto={p.texto} />;
  if (p.estado === null) {
    return (
      <p className="flex items-start gap-2 text-sm leading-[1.45] text-(--a-txt2)">
        <Copo aria-hidden className="mt-[3px] size-[18px] shrink-0 text-(--a-copo)" strokeWidth={1.5} />
        <span className="min-w-0 text-balance">{p.texto}</span>
      </p>
    );
  }
  return (
    <>
      <span className="inline-flex items-start gap-1.5 text-sm font-medium">
        {p.icono === 'info' ? (
          <Info aria-hidden className="mt-[0.1875rem] size-3.5 shrink-0" />
        ) : (
          <Copo aria-hidden className="mt-px size-[18px] shrink-0 text-(--a-copo) lg:mt-[3px]" strokeWidth={1.5} />
        )}
        <span className="min-w-0">{p.estado}</span>
      </span>
      <Texto texto={p.texto} />
    </>
  );
}

/** El que espera en fila (H2, `.d2-sig`): el título y su frase, los dos de `filaTexto` (tarea 24; revisión B2). */
function Despues({ d }: { d: PaqueteVista['despues'][number] }) {
  const corte = d.titulo.indexOf(' ') + 1;
  return (
    <div className="flex items-start gap-3 border-t border-(--a-hair) pt-3 text-left">
      <Layers2 aria-hidden className="mt-0.5 size-5 shrink-0" />
      <span className="flex flex-col gap-0.5">
        {/* El nombre baja entero si no cabe junto a «Después:» (la columna de computadora). */}
        <b className="font-medium">
          {d.titulo.slice(0, corte)}
          <span className="inline-block">{d.titulo.slice(corte)}</span>
        </b>
        <span className="text-sm leading-[1.45] text-(--a-txt2)">{d.detalle}</span>
      </span>
    </div>
  );
}

/** El botón chico del dibujo (`.btn.xs`): 44 px de alto y 16 px a los lados. */
const XS = 'px-4';

/** Una acción de la pausa en celular (`.d2-pz-a`): ligas y botones chicos de contorno. */
function AccionCelular({ a, v, acc }: { a: PausaAccion; v: PaqueteVista; acc: Acc }) {
  const fallo = !!acc.falla && 'requestId' in a && acc.falla.id === a.id;
  switch (a.id) {
    case 'solicitud':
    case 'escribenos':
      return (
        <Link href={a.href} className={aTextLink}>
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
          className={cn(aTextLink, fallo && 'text-em')}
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
 * Lo de la pausa en celular y tableta, abajo de la tarjeta (D-63). La pausa aceptada (empiece o no), en un solo renglón
 * con «Quitar» (crítica 1, C9). En revisión, sin texto: las dos ligas al centro, con 28 px entre ellas. Lo demás («No se
 * pudo», ya la usó), su texto y debajo sus acciones.
 */
function PausaCelular({ v, acc }: { v: PaqueteVista; acc: Acc }) {
  const acciones = v.acciones.map((a) => <AccionCelular key={a.id} a={a} v={v} acc={acc} />);
  if (!v.pausa) {
    if (acciones.length === 0) return null;
    return (
      // El `my-2` del aviso de falla y estos 8 px: 16 entre las ligas y el aviso (H15).
      <div className="flex flex-col items-center gap-2 border-t border-(--a-hair) pt-1 text-center">
        <div className="flex flex-wrap items-center justify-center gap-x-7">{acciones}</div>
        <Falla v={v} acc={acc} />
      </div>
    );
  }
  // C9 (crítica 1; `.gm-pz` de mas-3e-m.css): la pausa aceptada, empiece o no, en un renglón de 51 (la línea fina, 6 de
  // aire y «Quitar» de 44): el copo de 18, las fechas en 15 y «Quitar» a la derecha, sin raya. El lector oye «Quitar la
  // pausa». Los 8 de menos abajo (`margin-bottom: -8px`) acercan el renglón al borde de la tarjeta.
  if (v.renglon) {
    const quitar = v.acciones.find((a) => a.id === 'quitar');
    return (
      <div className="-mb-2 flex min-h-11 items-center gap-2 border-t border-(--a-hair) pt-1.5 text-[15px] leading-normal">
        <Copo aria-hidden className="size-[18px] shrink-0 text-(--a-copo)" strokeWidth={1.5} />
        <span className="min-w-0 flex-1">
          {v.renglon.antes}
          <b className="font-medium">{v.renglon.fechas}</b>
        </span>
        {quitar?.id === 'quitar' ? (
          <Link
            href={quitar.href}
            scroll={false}
            aria-label={quitar.label}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-sm text-[14px] font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-ink"
          >
            Quitar
          </Link>
        ) : null}
      </div>
    );
  }
  // Hoy no llega ninguna aquí (la pausa aceptada va en su renglón); se queda por si un estado nuevo pinta sin ícono.
  if (v.pausa.icono === null) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-(--a-hair) pt-3">
        <Texto texto={v.pausa.texto} className="min-w-0 flex-1 basis-32" />
        {acciones}
      </div>
    );
  }
  return (
    <div className="flex flex-col items-start gap-1.5 border-t border-(--a-hair) pt-3">
      <PausaTexto v={v} />
      {acciones.length > 0 ? (
        <div className="flex flex-col items-start gap-2">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">{acciones}</div>
          <Falla v={v} acc={acc} />
        </div>
      ) : null}
    </div>
  );
}

/**
 * Celular y tableta (H4, `paqCel` con «solo el número»): el número, «clases te quedan», «de 8 · Vence el 30 dic» (en
 * revisión, «de 8 · ❄ En revisión»; en pausa, la fecha del paquete y la pausa en su renglón, crítica 1) y el copo redondo
 * de 44 px; «Vence en 2 días» y «Ver paquetes» en su renglón; abajo, lo de
 * la pausa y la fila.
 */
export function PaqueteCelular({ v, onAviso }: { v: PaqueteVista; /** Con `null`, quita el aviso que haya. */ onAviso: (texto: string | null) => void }) {
  const acc = usePausaAcciones(onAviso);
  return (
    <section aria-label="Tu paquete" className="flex flex-col gap-3.5 rounded-[24px] border border-transparent bg-(--a-card) p-4 text-left shadow-(--a-card-shadow)">
      <div className="flex items-center gap-3.5">
        <Numero v={v} className="text-[52px] leading-[.9] tracking-[-.02em]" infinito="h-[30px] w-[60px]" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <b className="font-medium">{v.a}</b>
          <span className="text-sm leading-[1.45] text-(--a-txt2)">
            {v.de ? `${v.de} · ` : null}
            {/* Con la pausa en su renglón, arriba se queda la fecha del paquete (crítica 1, respuesta al choque 3). */}
            {v.renglon ? v.vence : <Fecha v={v} />}
          </span>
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
            <Link href={PAQUETES_DESDE_MIS} className={cn(aButton({ size: 'sm' }), XS)}>
              Ver paquetes
            </Link>
          ) : null}
        </div>
      ) : null}
      <PausaCelular v={v} acc={acc} />
      {v.despues.map((d) => (
        <Despues key={d.titulo} d={d} />
      ))}
    </section>
  );
}

/**
 * Una celda del pie en computadora (`.d2-rk .pase-pie button`): 44 px de alto y letra de 13. La línea entre celdas es el
 * fondo del pie, que se ve por el hueco de 1 px: sirve igual si no caben en un renglón y una baja.
 */
const CELDA =
  'flex min-h-11 flex-1 items-center justify-center gap-2 bg-(--a-card) px-1.5 text-[0.8125rem] leading-[1.5] font-medium whitespace-nowrap outline-none hover:bg-background focus-visible:bg-background focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink disabled:text-(--a-txt2) disabled:hover:bg-(--a-card)';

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
 * Computadora (H4, `railK`; compacta desde la 3e, D-63): en la columna de 280, el número a 56 px, una ficha de 18 por
 * clase, «Vence en 2 días», el estado de la pausa y la fila; abajo, un pie de botones («Ver paquetes», las de la pausa y
 * «Congelar»). Va sin su título: «Tu paquete» lo pone la pantalla.
 */
export function PaqueteColumna({ v, onAviso }: { v: PaqueteVista; /** Con `null`, quita el aviso que haya. */ onAviso: (texto: string | null) => void }) {
  const acc = usePausaAcciones(onAviso);
  const hayPie = v.verPaquetes || v.acciones.length > 0 || v.congelar;
  return (
    <div className="flex flex-col gap-2">
      {/* Sin nombre propio: la columna ya se llama «Tu paquete» (el `aside` y su título). */}
      <section className="flex flex-col overflow-hidden rounded-[24px] border border-transparent bg-(--a-card) shadow-(--a-card-shadow)">
        <div className="flex flex-col gap-3.5 px-4 pt-[18px] pb-4 text-left">
          {/* Con la letra muy grande, si junto al número no le caben 7 rem (a tamaño normal le sobran: 122 px junto a «12»), el
              texto baja abajo del número en vez de partir «Paquete» a media palabra. */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <Numero v={v} className="text-[56px] leading-none tracking-[-.03em]" infinito="h-6 w-12" />
            <span className="flex min-w-0 flex-1 basis-28 flex-col gap-0.5">
              {/* «12 clases te quedan» cabe justo: puede tomar 8 px del aire de la tarjeta antes de bajar a otro renglón. */}
              <b className="-mr-2 text-base font-medium">{v.a}</b>
              <span className="text-sm leading-[1.45] [overflow-wrap:anywhere] text-(--a-txt2)">{v.nombre}</span>
              <span className="text-sm leading-[1.45] text-(--a-txt2)">
                <Fecha v={v} />
              </span>
            </span>
          </div>
          {v.fichas ? (
            <div role="img" aria-label={`${v.fichas.llenas} de ${v.fichas.de} clases`} className="flex flex-wrap gap-1.5">
              {Array.from({ length: v.fichas.de }, (_, i) => (
                <i key={i} className={cn('size-[18px] rounded-full', i < (v.fichas?.llenas ?? 0) ? 'bg-ink' : 'shadow-[inset_0_0_0_1.5px_rgb(44_44_44/0.25)]')} />
              ))}
            </div>
          ) : null}
          {v.urge ? (
            <div>
              <Urge texto={v.urge} />
            </div>
          ) : null}
          {v.pausa ? (
            <div className="flex flex-col items-start gap-1 border-t border-(--a-hair) pt-2.5">
              <PausaTexto v={v} />
            </div>
          ) : null}
          {v.despues.map((d) => (
            <Despues key={d.titulo} d={d} />
          ))}
        </div>
        {hayPie ? (
          <div className="flex flex-wrap gap-px border-t border-(--a-hair) bg-(--a-hair) bg-clip-padding">
            {v.verPaquetes ? (
              <Link href={PAQUETES_DESDE_MIS} className={CELDA}>
                {/* Con las de la pausa al lado no cabe: se queda la palabra. */}
                {v.acciones.length === 0 ? <Ticket aria-hidden className="size-4 shrink-0" strokeWidth={1.7} /> : null}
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

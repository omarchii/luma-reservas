'use client';

import { ArrowLeftRight, Calendar, Info } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, useTransition } from 'react';
import { pedirPausaAction } from '@/app/alumna/_acciones/mis-clases';
import { AButton } from '@/components/alumna/button';
import { AButtonError, ASinInternet } from '@/components/alumna/button-error';
import { ET } from '@/components/alumna/et';
import { A_AREA, ALabel } from '@/components/alumna/field';
import { ANotice } from '@/components/alumna/notice';
import { ATextLink } from '@/components/alumna/text-link';
import { BORRADOR_PAUSA, alertaTexto, faltaTexto, recuperarBorrador, resumenPausa, tocarDia, type Alerta, type BorradorPausa, type Limites, type Resumen, type Seleccion } from '@/lib/alumna/calendario-pausa';
import type { PaqueteCongelable } from '@/lib/alumna/congelar';
import { MOTIVOS, OTRO_TEXTO } from '@/lib/alumna/mis-clases-textos';
import type { FreezeReason } from '@/lib/booking/freeze';
import { prefersReducedMotion } from '@/lib/breakpoints';
import { GENERIC_ERROR } from '@/lib/messages';
import { cn } from '@/lib/utils';
import { Calendario } from './calendario';

/*
 * Congela tu paquete (H14; `PINTA.cong` con `forma: 'una'`): 1 el motivo, 2 las fechas y «Tu solicitud» con el botón.
 * Los valores salen de mas-2d.css: `.tj` (16 px de relleno, 14 entre piezas), `.d2-nu`, `.d2-seg`, `.d2-res`,
 * `.d2-res-c`, `.d2-rn`, `.d2-rl`, `.d2-al` y, en computadora, `.d2-u2` y `.d2-u3`.
 */

/** `.tj` con `gap:14px`. */
const TARJETA = 'flex flex-col gap-3.5 rounded-[24px] border border-transparent bg-(--a-card) p-4 shadow-(--a-card-shadow)';
/** `.t3`. */
const H2 = 'font-heading text-xl leading-6 font-normal';
/** `.ch`. */
const CH = 'text-sm leading-[1.45] text-(--a-txt2)';
/** El aviso de falla del dibujo, cuando el servidor no dice algo propio. */
const FALLA = 'No pudimos enviar tu solicitud. Inténtalo de nuevo.';

/** El número en un círculo de contorno de cada parte (`.d2-nu`). */
function Nu({ n }: { n: number }) {
  return (
    <span aria-hidden className="mr-2.5 inline-grid size-6 place-items-center rounded-full align-[3px] font-heading text-[13px] leading-none shadow-[inset_0_0_0_1px_rgb(44_44_44/0.3)]">
      {n}
    </span>
  );
}

/** «Una pausa dura… máximo.» y «Puedes elegir…» en dos renglones (`dosR` del dibujo), en computadora. */
function DosRenglones({ texto }: { texto: string }) {
  const i = texto.indexOf('. ');
  if (i < 0) return texto;
  return (
    <>
      <span className="lg:block">{texto.slice(0, i + 1)}</span> <span className="lg:block">{texto.slice(i + 2)}</span>
    </>
  );
}

/**
 * `.d2-al`: el aviso al tocar un día que no se puede (celular, en lugar del resumen). `alerta`: lo anuncia él mismo; sin
 * ella va dentro del resumen vivo, que ya lo dice (A8 del C8: un `alert` dentro de `aria-live` se leía dos veces).
 */
function AlertaCelular({ texto, alerta = false }: { texto: string; alerta?: boolean }) {
  return (
    <p role={alerta ? 'alert' : undefined} className="flex items-start gap-2.5 text-left text-sm leading-[1.45] text-em">
      <Info aria-hidden className="mt-0.5 size-[18px] shrink-0" />
      <span>{texto}</span>
    </p>
  );
}

/** «Tu solicitud»: lo que va a pasar con las fechas que lleva (`resD`). El número, a 36 px en celular y a 48 en computadora. */
function ResumenVista({ res }: { res: Resumen }) {
  if (res.paso === 'fechas') return <p className="text-(--a-txt2)">Elige el primer día de tu pausa.</p>;
  if (res.paso === 'ultimo')
    return (
      <p className="text-(--a-txt2)">
        Desde el <b className="font-medium text-ink">{res.desde}</b>. Ahora toca el último día.
      </p>
    );
  if (res.paso === 'problema') return <AlertaCelular texto={res.texto} />;
  return (
    <>
      <p className="flex items-center gap-3.5">
        <b className="font-heading text-[36px] leading-none font-normal lg:text-[48px]">{res.dias}</b>
        <span className="flex flex-col gap-0.5 text-left">
          <b className="font-medium">
            {res.dias === 1 ? 'día' : 'días'}
            {res.maximo ? ' · el máximo' : ''}
          </b>
          <span className={CH}>{res.rango}</span>
        </span>
      </p>
      <ul className="flex flex-col gap-1.5 text-left">
        <li className={cn('flex items-start gap-2.5', CH)}>
          <Calendar aria-hidden className="mt-[3px] size-4 shrink-0 text-ink" />
          <span>
            Tu paquete vencería el <b className="font-medium text-ink">{res.venceria}</b>.
          </span>
        </li>
        {res.regresan ? (
          <li className={cn('flex items-start gap-2.5', CH)}>
            <ArrowLeftRight aria-hidden className="mt-[3px] size-4 shrink-0 text-ink" />
            <span>{res.regresan}</span>
          </li>
        ) : null}
      </ul>
    </>
  );
}

/** Lo elegido mientras no se manda (`recuperarBorrador`): uno solo, del paquete que se está pidiendo. */
const BORRADOR = BORRADOR_PAUSA;

/**
 * El borrador de este paquete, si sigue valiendo. El de otro paquete (o uno que ya no vale) se borra. `sessionStorage`
 * puede fallar (almacenamiento bloqueado): entonces el formulario empieza vacío, como antes.
 */
function leerBorrador(paquete: string, lim: Limites): Omit<BorradorPausa, 'paquete'> | null {
  try {
    const raw = sessionStorage.getItem(BORRADOR);
    if (!raw) return null;
    const b = recuperarBorrador(JSON.parse(raw), paquete, lim);
    if (!b) sessionStorage.removeItem(BORRADOR);
    return b;
  } catch {
    return null;
  }
}

function guardarBorrador(b: BorradorPausa | null) {
  try {
    if (b) sessionStorage.setItem(BORRADOR, JSON.stringify(b));
    else sessionStorage.removeItem(BORRADOR);
  } catch {
    // Sin almacenamiento no se recuerda; el formulario sigue funcionando.
  }
}

const sinCambios = () => () => {};

const SACUDE: Keyframe[] = [
  { transform: 'translateX(0)' },
  { transform: 'translateX(-5px)', offset: 0.15 },
  { transform: 'translateX(5px)', offset: 0.3 },
  { transform: 'translateX(-4px)', offset: 0.45 },
  { transform: 'translateX(4px)', offset: 0.6 },
  { transform: 'translateX(-2px)', offset: 0.75 },
  { transform: 'translateX(2px)', offset: 0.9 },
  { transform: 'translateX(0)' },
];

/**
 * Congela tu paquete: el formulario (H14). `onEnviando(true)` al mandar, para que la página diga «Solicitud enviada.»
 * cuando la acción la vuelva a pedir con la solicitud en revisión; `onEnviando(false)` si no se mandó.
 */
export function PausaForm({
  p,
  today,
  pausaDiasMax,
  onEnviando,
  onTocar,
}: {
  p: PaqueteCongelable;
  today: string;
  pausaDiasMax: number;
  onEnviando: (si: boolean) => void;
  /** Tocó un motivo o un día: quien la pinta cierra el aviso de «listo», que en celular taparía el resumen fijo. */
  onTocar?: () => void;
}) {
  const router = useRouter();
  const lim = { today, expiresOn: p.expiresOn, diasQuedan: p.diasQuedan };
  // Recuerda lo elegido (D1): si tocó la campana y regresó con la ✕, la página se vuelve a montar en el navegador y lo
  // lee antes de pintar. Al hidratar (entrada directa o recarga) empieza vacío, igual que en el servidor: no se descuadra
  // la hidratación (el patrón de `useDesdeCampana`).
  const enCliente = useSyncExternalStore(sinCambios, () => true, () => false);
  const [inicio] = useState(() => (enCliente ? leerBorrador(p.id, lim) : null));
  const [motivo, setMotivo] = useState<FreezeReason | null>(inicio?.motivo ?? null);
  const [nota, setNota] = useState(inicio?.nota ?? '');
  const [sel, setSel] = useState<Seleccion>(inicio?.sel ?? null);
  // Si empezó vacío por hidratar, lo guardado se olvida: lo que se recuerda es lo que se ve (si no, una recarga lo
  // escondería y volvería a salir al regresar a la página).
  const hidrato = useRef(!enCliente);
  useEffect(() => {
    if (hidrato.current) guardarBorrador(null);
  }, []);
  // Se guarda solo lo que ella cambió: al montar no se escribe.
  const cambio = useRef(false);
  useEffect(() => {
    if (cambio.current) guardarBorrador(motivo || nota || sel ? { paquete: p.id, motivo, nota, sel } : null);
  }, [motivo, nota, sel, p.id]);
  const [alerta, setAlerta] = useState<Alerta>(null);
  const [falla, setFalla] = useState<{ tipo: 'red' } | { tipo: 'servidor'; texto: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const cal = useRef<HTMLDivElement>(null);
  const resCel = useRef<HTMLDivElement>(null);
  const motivoId = useId();
  const fechasId = useId();
  const notaId = useId();
  const ayudaId = useId();
  const fallaId = useId();
  const conClase = useMemo(() => new Set(p.reservas.map((r) => r.date)), [p.reservas]);
  const res = resumenPausa(p, sel, today, pausaDiasMax);
  const falta = faltaTexto(motivo, nota, sel, res);
  const aviso = alertaTexto(alerta, sel, lim);

  /** El calendario (y en celular, el resumen) se sacude y el teléfono vibra si puede; con «reducir movimiento», solo el aviso. */
  function sacudir() {
    if ('vibrate' in navigator) navigator.vibrate(60);
    if (prefersReducedMotion()) return;
    // En computadora el resumen no es una tarjeta y no se mueve; solo el calendario.
    const celular = !window.matchMedia('(min-width: 64rem)').matches;
    for (const el of celular ? [cal.current, resCel.current] : [cal.current]) el?.animate(SACUDE, { duration: 500, easing: 'cubic-bezier(0.36, 0.07, 0.19, 0.97)' });
  }

  function tocar(d: string) {
    cambio.current = true;
    onTocar?.();
    const r = tocarDia(sel, d, lim);
    setSel(r.sel);
    setAlerta(r.alerta);
    setFalla(null);
    if (r.alerta) sacudir();
  }

  function enviar() {
    if (falta || !motivo || !sel?.to) return;
    const datos = { packageId: p.id, fromDate: sel.from, toDate: sel.to, reason: motivo, reasonNote: motivo === 'otro' ? nota.trim() : null };
    setFalla(null);
    onEnviando(true);
    startTransition(async () => {
      const r = await pedirPausaAction(datos).catch(() => null);
      if (r?.ok) {
        // Ya se mandó: no hay nada que recordar.
        cambio.current = false;
        return guardarBorrador(null);
      }
      onEnviando(false);
      if (!r) return setFalla({ tipo: 'red' });
      setFalla({ tipo: 'servidor', texto: r.message === GENERIC_ERROR ? FALLA : r.message });
      // Si algo cambió mientras tanto (otra pestaña la mandó, el equipo la resolvió), la página lo dice.
      router.refresh();
    });
  }

  const borrar = sel ? (
    <ATextLink
      onClick={() => {
        cambio.current = true;
        setSel(null);
        setAlerta(null);
      }}
    >
      Borrar
    </ATextLink>
  ) : null;

  const boton = falta ? (
    <>
      <AButton block disabled>
        Enviar solicitud
      </AButton>
      <small className="text-center text-sm leading-[21px] text-(--a-txt2)">{falta}</small>
    </>
  ) : (
    <>
      <AButton block loading={pending} onClick={enviar} failed={!!falla} aria-describedby={falla ? fallaId : undefined}>
        {pending ? 'Enviando…' : 'Enviar solicitud'}
      </AButton>
      {falla?.tipo === 'red' ? (
        <ASinInternet id={fallaId} />
      ) : falla ? (
        <AButtonError id={fallaId}>{falla.texto}</AButtonError>
      ) : (
        <small className="text-center text-sm leading-[21px] text-(--a-txt2)">El equipo la revisa y te avisamos</small>
      )}
    </>
  );

  return (
    // B4 (3e): desde 1440, al centro de la página, con su título (`congelar-vista.tsx`).
    <div className="flex flex-col gap-4 lg:max-w-[920px] min-[1440px]:mx-auto min-[1440px]:w-full">
      <section aria-labelledby={motivoId} className={TARJETA}>
        <h2 id={motivoId} className={H2}>
          <Nu n={1} />
          ¿Por qué la pides?
        </h2>
        <div role="radiogroup" aria-labelledby={motivoId} className="grid grid-cols-3 overflow-hidden rounded-[16px] shadow-[inset_0_0_0_1px_rgb(44_44_44/0.25)]">
          {MOTIVOS.map((m, i) => (
            <label
              key={m.value}
              className={cn(
                'grid min-h-12 cursor-pointer place-items-center px-1.5 text-center text-sm leading-[21px] font-medium transition-colors duration-200 motion-reduce:transition-none',
                'has-checked:bg-ink has-checked:text-background has-checked:shadow-none has-focus-visible:ring-2 has-focus-visible:ring-ink has-focus-visible:ring-inset',
                i > 0 && 'shadow-[-1px_0_0_rgb(44_44_44/0.2)]',
              )}
            >
              <input
                type="radio"
                name="motivo"
                value={m.value}
                checked={motivo === m.value}
                onChange={() => {
                  cambio.current = true;
                  onTocar?.();
                  setMotivo(m.value);
                  setFalla(null);
                }}
                className="sr-only"
              />
              {m.label}
            </label>
          ))}
        </div>
        {motivo === 'otro' ? (
          <div className="flex flex-col gap-2">
            <ALabel htmlFor={notaId}>{OTRO_TEXTO.pide}</ALabel>
            <textarea
              id={notaId}
              value={nota}
              onChange={(e) => {
                cambio.current = true;
                setNota(e.target.value);
                setFalla(null);
              }}
              maxLength={OTRO_TEXTO.max}
              rows={2}
              aria-describedby={ayudaId}
              className={cn(A_AREA, 'rounded-[24px] text-sm leading-[21px] font-medium')}
            />
            <p id={ayudaId} className={cn('flex justify-between gap-3 font-medium', CH)}>
              <span>{OTRO_TEXTO.ayuda}</span>
              <span className="shrink-0">
                {nota.length} / {OTRO_TEXTO.max}
              </span>
            </p>
          </div>
        ) : null}
      </section>

      {/* Celular: la tarjeta de las fechas y, abajo, «Tu solicitud» y el botón. Computadora: una sola tarjeta, con «Tu solicitud» a la derecha (`.d2-u2`). */}
      <div className={cn(TARJETA, 'max-lg:contents lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-9')}>
        <section aria-labelledby={fechasId} className={cn(TARJETA, 'lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none')}>
          <div className="flex min-h-11 items-center justify-between gap-3">
            <h2 id={fechasId} className={H2}>
              <Nu n={2} />
              ¿Qué días?
            </h2>
            {borrar}
          </div>
          <Calendario ref={cal} lim={lim} sel={sel} conClase={conClase} onTocar={tocar} />
          {aviso ? (
            <ANotice tone="error" className="hidden lg:flex">
              <DosRenglones texto={aviso} />
            </ANotice>
          ) : null}
          <p className={cn('flex items-center gap-2', CH)}>
            <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-em" />
            Tienes clase ese día
          </p>
        </section>

        {/*
          «Tu solicitud». Celular (`.pie.pv-fijo` con `.d2-res-c`): fijo abajo, siempre a la vista mientras elige (sin la
          barra de abajo, decidido por el usuario el 2026-12-05): el resumen en su tarjeta (o el aviso si tocó un día que
          no se puede), el botón y su renglón, sobre un degradado del fondo (`margin: auto -l-m 0`, `padding: 16px l-m
          20px`). Al final de la página queda pegado abajo: la columna no deja su aire (`-mb-8`). Computadora (`.d2-u3`):
          a la derecha, tras una línea fina, con el botón abajo. Una sola pieza para los dos anchos: el botón y su aviso
          no se repiten.
        */}
        <div
          data-pie-fijo
          className={cn(
            'flex flex-col items-center gap-2 lg:items-stretch lg:gap-3.5 lg:self-stretch lg:border-l lg:border-(--a-hair) lg:pl-8',
            'max-lg:sticky max-lg:bottom-0 max-lg:z-[4] max-lg:-mx-5 max-lg:-mb-8 max-lg:bg-[linear-gradient(180deg,transparent,var(--background)_16px)] max-lg:px-5 max-lg:pt-4 max-lg:pb-[calc(20px+env(safe-area-inset-bottom))]',
          )}
        >
          <p className={cn(ET, 'hidden lg:block')}>Tu solicitud</p>
          {/* A8 del C8: solo el resumen es región viva; el aviso de celular, a su lado, es su propio `alert`. Así el lector lo
              dice una vez. La región viva nunca se esconde (una que reaparece ya llena casi nunca se anuncia): mientras se ve
              el aviso, solo se esconde lo de adentro. Los 8 (12 en computadora) entre renglones son de la región; la
              tarjeta no lleva espacio propio porque el aviso y el resumen nunca se ven juntos. */}
          <div
            ref={resCel}
            className="flex w-full flex-col rounded-[20px] bg-(--a-card) px-4 py-3.5 text-left shadow-(--a-card-shadow) lg:rounded-none lg:bg-transparent lg:p-0 lg:shadow-none"
          >
            {aviso ? (
              <div className="lg:hidden">
                <AlertaCelular alerta texto={aviso} />
              </div>
            ) : null}
            <div aria-live="polite" className="flex flex-col gap-2 lg:gap-3">
              <div className={aviso ? 'max-lg:hidden lg:contents' : 'contents'}>
                <ResumenVista res={res} />
              </div>
            </div>
          </div>
          {/* El error del botón va a lo ancho y a la izquierda, como el dibujo (`.campo-m`); el renglón de abajo, al centro. */}
          <div className="flex w-full flex-col items-center gap-2 lg:mt-auto lg:items-stretch [&>[role=alert]]:self-stretch [&>[role=alert]]:text-left">{boton}</div>
        </div>
      </div>
    </div>
  );
}

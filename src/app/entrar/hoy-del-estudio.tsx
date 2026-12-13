'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { alMinuto, escucharReloj } from '@/lib/panel/clases/reloj';
import { barraDeHoy, finDelDia, type ClaseDeHoy, type Tramo } from '@/lib/panel/hoy-en-entrar';
import { releerConRed } from '@/lib/panel/releer-con-red';
import { cn } from '@/lib/utils';

const escuchar = (avisar: () => void) => escucharReloj(avisar, document);
/** Lo que tardan en entrar las horas (libre-d.css:590-593): 0,6 s de espera y 0,28 s entre una y otra. */
const retraso = (n: number) => `${0.6 + n * 0.28}s`;
const LLENA = 'origin-left motion-safe:animate-[luma-barra-llena_.28s_linear_backwards]';

/**
 * La barra de horarios de Entrar, sobre la foto, solo en computadora (dibujo `regla`, fuente/libre-d.js:85-95; estilos de
 * libre-c.css:125-136 y libre-d.css:575-598). Las horas son las clases de hoy que manda el servidor.
 *
 * La hora: en el HTML del servidor y al hidratar, la del servidor (los dos pintan lo mismo); después corre en el navegador
 * cada minuto, con lo que el reloj del aparato se aparta del servidor ya descontado (un aparato con otra hora no cambia lo
 * que dice). Al pasar la medianoche de Cancún se queda en el último minuto del día y vuelve a leer la página, para traer
 * las clases del día nuevo.
 */
export function HoyDelEstudio({ dia, clases, ahora: delServidor }: { dia: string; clases: ClaseDeHoy[]; ahora: number }) {
  const router = useRouter();
  const [desfase] = useState(() => delServidor - Date.now());
  const minuto = useSyncExternalStore(
    escuchar,
    () => alMinuto(Date.now() + desfase),
    () => alMinuto(delServidor),
  );
  const fin = finDelDia(dia);
  const otroDia = minuto > fin;
  useEffect(() => {
    if (!otroDia) return;
    return releerConRed({ leer: () => router.refresh(), win: window });
  }, [otroDia, router]);

  // Las entradas (la tarjeta sube, las horas se llenan) solo al llegar, como `.nv` del dibujo: al ponerse al día no se repiten.
  const [nueva, setNueva] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setNueva(false), (0.6 + clases.length * 0.28 + 0.5) * 1000 + 200);
    return () => clearTimeout(t);
  }, [clases.length]);

  const barra = useMemo(() => barraDeHoy(clases, new Date(Math.min(minuto, fin))), [clases, minuto, fin]);
  const { reloj } = barra;
  return (
    // `data-hoy-entrar`, `data-reloj-*` y `data-avance`: la red las fija a una hora (capturas-comun.ts, `sinReloj`).
    <div
      data-hoy-entrar
      className={cn(
        'flex w-full max-w-[28.75rem] flex-col gap-2.5 rounded-[1.25rem] bg-paper px-5 pt-[1.125rem] pb-4 shadow-card',
        nueva && 'motion-safe:animate-[luma-barra-sube_.5s_.2s_var(--e-out)_backwards]',
      )}
    >
      <p className="text-[0.8125rem] font-medium">{barra.fecha}</p>
      {barra.hayClases && (
        <div className="grid grid-cols-2 gap-5">
          <Turno tramos={barra.manana} vacio="En la mañana no hay clases" nueva={nueva} />
          <Turno tramos={barra.tarde} vacio="En la tarde no hay clases" nueva={nueva} />
        </div>
      )}
      <p className="text-[0.8125rem] text-muted-ink">
        Son las{' '}
        <b className="text-ink">
          <span data-reloj-h>{reloj.hora}</span>
          <span className="motion-safe:animate-[luma-barra-parpa_1s_ease-in-out_infinite_alternate]">:</span>
          <span data-reloj-m>{reloj.minutos}</span> {reloj.sufijo}
        </b>
        . <span data-reloj-frase>{barra.frase}</span>
      </p>
    </div>
  );
}

function Turno({ tramos, vacio, nueva }: { tramos: Tramo[]; vacio: string; nueva: boolean }) {
  if (!tramos.length) return <p className="self-center text-[0.8125rem] text-muted-ink">{vacio}</p>;
  return (
    <div className="grid grid-cols-3 gap-[0.3125rem]">
      {tramos.map((t) => (
        <Hora key={t.n} t={t} nueva={nueva} />
      ))}
    </div>
  );
}

/** Una hora: su barrita (la de ahora, llena hasta el minuto con su marca; las ya pasadas, en gris) y la hora debajo. */
function Hora({ t, nueva }: { t: Tramo; nueva: boolean }) {
  const va = t.estado === 'va';
  const animationDelay = nueva ? retraso(t.n) : undefined;
  return (
    <span className="flex min-w-0 flex-col gap-[0.4375rem]">
      <span aria-hidden className="relative block h-1 rounded-[4px] bg-arena">
        {t.estado === 'ya' && <span className={cn('absolute inset-y-0 left-0 w-full rounded-[4px] bg-[rgb(44_44_44/0.32)]', nueva && LLENA)} style={{ animationDelay }} />}
        {va && (
          <>
            <span
              className={cn('absolute inset-y-0 left-0 rounded-[4px] bg-ink', nueva && 'origin-left motion-safe:animate-[luma-barra-llena_.5s_ease-out_backwards]')}
              data-avance="ancho"
              style={{ width: `${t.avance}%`, animationDelay }}
            />
            {/* La marca de la hora: se corre lo que lleva la clase (el ancho de la barrita es el suyo). */}
            <span className={cn('absolute inset-0', nueva && 'motion-safe:animate-[luma-barra-marca_.5s_ease-out_backwards]')} data-avance="marca" style={{ translate: `${t.avance}% 0`, animationDelay }}>
              <span className="absolute -top-[0.3125rem] left-0 h-3.5 w-0.5 rounded-[2px] bg-em" />
            </span>
          </>
        )}
      </span>
      <span className={cn('text-xs tracking-[-.01em] whitespace-nowrap', va ? 'font-semibold text-ink' : 'text-muted-ink')}>{t.etiqueta}</span>
    </span>
  );
}

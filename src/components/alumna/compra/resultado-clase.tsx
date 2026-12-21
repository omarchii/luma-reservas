'use client';

import { Ticket } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { tomarLugarAction } from '@/app/alumna/_acciones/espera';
import { reservarAction } from '@/app/alumna/_acciones/horario';
import { AButton } from '@/components/alumna/button';
import { AButtonError } from '@/components/alumna/button-error';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ET } from '@/components/alumna/et';
import { Hora } from '@/components/alumna/hora';
import { horarioHref } from '@/components/alumna/horario/params';
import { aTextLink } from '@/components/alumna/text-link';
import type { ActionResult } from '@/lib/action-result';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { HOJA_CLASE, PAGO, PAGO_LISTO, claseDespuesTextos } from '@/lib/alumna/compra-textos';
import type { TomarResult } from '@/lib/alumna/espera';
import { ERROR_TOMAR, FUERA_DE_USO } from '@/lib/alumna/espera-textos';
import type { ReservarResult } from '@/lib/alumna/reservar';
import type { VistaCompra } from '@/lib/compra/estado';
import type { ClaseDelResultado } from '@/lib/compra/resultado';
import { cn } from '@/lib/utils';
import { salirDeCompra, sinRedEsNull } from './ir-a-compra';

/*
 * La clase que quedó pendiente al pagar (O4: «Su clase quedó pendiente»): su tarjeta (`.go-cl`) y lo que puede hacer con
 * ella, «Reservar la de las 10:00 AM» o «Tomar mi lugar», y la liga «Elegir otra clase». Qué va lo dice el servidor
 * (`claseDespues`); si la acción no pudo, se dice con el texto que ella ya trae.
 */

/** Su tarjeta: la foto, el día, la hora y la coach; con oferta viva, hasta cuándo se le guarda. Todo al centro. */
export function TarjetaClase({ clase, guardadaHasta }: { clase: ClaseDelResultado; /** "09:20", con oferta viva. */ guardadaHasta: string | null }) {
  return (
    <section aria-label={PAGO_LISTO.claseAria} data-clase-resultado className="flex items-center justify-center gap-4 rounded-[24px] bg-(--a-card) px-4 py-3.5 shadow-(--a-card-shadow)">
      {clase.coach ? <CoachAvatar coach={clase.coach} size="l" /> : null}
      <span className="flex min-w-0 flex-col">
        <span className={ET}>{clase.dia}</span>
        <Hora time={clase.time} className="leading-[1.15]" />
        {clase.coach ? <span className="text-sm leading-[1.45] text-(--a-txt2)">{PAGO_LISTO.claseCoach(clase.coach.short, clase.duracion)}</span> : null}
        {guardadaHasta ? (
          <span className="mt-1 flex items-center gap-1.5 text-sm leading-[1.45] text-ink">
            <Ticket aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />
            <span className="[text-wrap:balance]">{PAGO.guardamos(guardadaHasta)}</span>
          </span>
        ) : null}
      </span>
    </section>
  );
}

/**
 * Lo que sigue tras la acción. `ir`: a su Reserva hecha. `error`: bajo el botón, que sigue ahí (`releer`: la acción contestó
 * que algo cambió y la página se vuelve a leer). `cerro`: ya no hay lugar que tomar; el renglón toma el lugar del botón y
 * queda «Elegir otra clase». `{}`: la acción ya volvió a pintar la página y el servidor dice cómo quedó.
 */
export type Sigue = { ir?: string; error?: string; releer?: boolean; cerro?: string };

export function trasReservar(r: ActionResult<ReservarResult> | null): Sigue {
  if (r === null) return { error: ALUMNA_NETWORK_ERROR, releer: false };
  if (!r.ok) return { error: r.message, releer: true };
  if (r.data.kind === 'hecha') return { ir: `/clase/${r.data.classId}/hecha` };
  // Sin escoger reformer solo se responde `tomado` con la clase llena (`reservar`).
  return { cerro: HOJA_CLASE.clase_llena.apoyo };
}

export function trasTomar(r: ActionResult<TomarResult> | null): Sigue {
  if (r === null) return { error: ERROR_TOMAR, releer: false };
  if (!r.ok) return { error: r.message, releer: true };
  switch (r.data.kind) {
    case 'hecha':
      return { ir: `/clase/${r.data.classId}/hecha` };
    case 'sin_clase':
      return { cerro: r.data.text };
    case 'fuera_de_uso':
      return { cerro: FUERA_DE_USO };
    case 'tiempo':
      return {};
  }
}

/** El botón de su clase, su error y «Elegir otra clase». */
export function AccionClase({ despues, clase, ofertaId }: { despues: VistaCompra['claseDespues']; clase: ClaseDelResultado | null; ofertaId: string | null }) {
  const router = useRouter();
  const errorId = useId();
  const liga = useRef<HTMLAnchorElement>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cerro, setCerro] = useState<string | null>(null);
  // Sin lugar que tomar, el botón que tenía el foco ya no está: pasa a «Elegir otra clase» (como `LugarCuerpo`).
  useEffect(() => {
    if (cerro) liga.current?.focus();
  }, [cerro]);
  if (!despues) return null;
  const t = claseDespuesTextos(despues, clase?.time ?? null);
  const pide =
    despues === 'reservar' && clase
      ? async () => trasReservar(await sinRedEsNull(reservarAction({ classId: clase.id })))
      : despues === 'tomar_mi_lugar' && ofertaId
        ? async () => trasTomar(await sinRedEsNull(tomarLugarAction({ entryId: ofertaId })))
        : null;

  async function tocar() {
    if (!pide) return;
    setError(null);
    setOcupado(true);
    const s = await pide();
    // Va a su Reserva hecha con carga completa (R2): el botón sigue ocupado hasta que la página cambia.
    if (s.ir) return salirDeCompra(s.ir);
    setOcupado(false);
    setCerro(s.cerro ?? null);
    setError(s.error ?? null);
    if (s.releer) router.refresh();
  }

  const falla = cerro ?? error;
  return (
    <>
      {t.boton && pide && !cerro ? (
        <AButton block loading={ocupado} failed={!!error} aria-describedby={error ? errorId : undefined} onClick={() => void tocar()} data-boton-resultado>
          {t.boton}
        </AButton>
      ) : null}
      {falla ? (
        <AButtonError id={errorId} al="centro">
          {falla}
        </AButtonError>
      ) : null}
      {/* Carga completa (R2): liga normal, nunca `<Link>`. */}
      <a ref={liga} href={clase ? horarioHref(clase.date, null) : '/'} className={cn(aTextLink, 'self-center')} data-liga-resultado>
        <span>{t.liga}</span>
      </a>
    </>
  );
}

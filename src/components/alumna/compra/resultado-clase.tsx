'use client';

import { Ticket } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { tomarLugarDeCompraAccion } from '@/app/alumna/_acciones/compra-resultado';
import { reservarDeCompraAccion } from '@/app/alumna/_acciones/compra-resultado';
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
import { ERROR_TOMAR, FUERA_DE_USO, TITULO_TIEMPO } from '@/lib/alumna/espera-textos';
import type { ReservarResult } from '@/lib/alumna/reservar';
import type { VistaCompra } from '@/lib/compra/estado';
import type { ClaseDelResultado } from '@/lib/compra/resultado';
import { SESSION_CLOSED } from '@/lib/messages';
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
    <section aria-label={PAGO_LISTO.claseAria} data-clase-resultado className="flex items-center justify-center gap-4 rounded-[24px] border border-transparent bg-(--a-card) px-4 py-3.5 shadow-(--a-card-shadow)">
      {clase.coach ? <CoachAvatar coach={clase.coach} size="l" /> : null}
      <span className="flex min-w-0 flex-col">
        <span className={ET}>{clase.dia}</span>
        <Hora time={clase.time} className="leading-[1.15] [&_small]:ml-1 [&_small]:tracking-[.06em]" />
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
 * Lo que sigue tras la acción. `ir`: a su Reserva hecha. `recargar`: se cerró la sesión; se carga la página entera, que lleva a
 * Entrar (con el router se iría con la CSP de la compra, R2). `error`: bajo el botón, que sigue ahí. `cerro`: ya no hay lugar
 * que tomar; el renglón toma el lugar del botón y queda «Elegir otra clase». `releer`: algo cambió y la página se vuelve a leer.
 */
export type Sigue = { ir?: string; recargar?: true; error?: string; cerro?: string; releer?: boolean };

const falloLaAccion = (mensaje: string): Sigue => (mensaje === SESSION_CLOSED ? { recargar: true } : { error: mensaje, releer: true });

export function trasReservar(r: ActionResult<ReservarResult> | null): Sigue {
  if (r === null) return { error: ALUMNA_NETWORK_ERROR, releer: false };
  if (!r.ok) return falloLaAccion(r.message);
  if (r.data.kind === 'hecha') return { ir: `/clase/${r.data.classId}/hecha` };
  // Sin escoger reformer solo se responde `tomado` con la clase llena (`reservar`).
  return { cerro: HOJA_CLASE.clase_llena.apoyo };
}

export function trasTomar(r: ActionResult<TomarResult> | null): Sigue {
  if (r === null) return { error: ERROR_TOMAR, releer: false };
  if (!r.ok) return falloLaAccion(r.message);
  switch (r.data.kind) {
    case 'hecha':
      return { ir: `/clase/${r.data.classId}/hecha` };
    case 'sin_clase':
      return { cerro: r.data.text, releer: true };
    case 'fuera_de_uso':
      return { cerro: FUERA_DE_USO, releer: true };
    case 'tiempo':
      // El título de la ventana de la oferta cuando vence.
      return { cerro: `${TITULO_TIEMPO.antes} ${TITULO_TIEMPO.enfasis}`, releer: true };
  }
}

/** El botón de su clase, su error y «Elegir otra clase». */
export function AccionClase({ despues, clase, ofertaId }: { despues: VistaCompra['claseDespues']; clase: ClaseDelResultado | null; ofertaId: string | null }) {
  const router = useRouter();
  const errorId = useId();
  const liga = useRef<HTMLAnchorElement>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // `en`: lo que ofrecía el botón que ya no sirve. Si al releer el servidor ofrece otra cosa, el suyo sí sale.
  const [cerro, setCerro] = useState<{ texto: string; en: VistaCompra['claseDespues'] } | null>(null);
  const t = despues ? claseDespuesTextos(despues, clase?.time ?? null) : null;
  const pide =
    despues === 'reservar' && clase
      ? async () => trasReservar(await sinRedEsNull(reservarDeCompraAccion({ classId: clase.id })))
      : despues === 'tomar_mi_lugar' && ofertaId
        ? async () => trasTomar(await sinRedEsNull(tomarLugarDeCompraAccion({ entryId: ofertaId })))
        : null;
  const boton = pide && !(cerro && cerro.en === despues) ? (t?.boton ?? null) : null;

  // Si el botón se va (se cerró aquí o lo quitó el servidor al releer) y con él el foco, pasa a «Elegir otra clase».
  const habia = useRef(false);
  const hay = boton !== null;
  useEffect(() => {
    if (habia.current && !hay && (document.activeElement === null || document.activeElement === document.body)) liga.current?.focus();
    habia.current = hay;
  }, [hay]);
  // Al salir se queda ocupado: si con «Atrás» el navegador devuelve esta página tal cual (bfcache), se carga de nuevo (como
  // `elige-paquete.tsx`).
  useEffect(() => {
    const alVolver = (e: PageTransitionEvent) => {
      if (e.persisted) window.location.reload();
    };
    window.addEventListener('pageshow', alVolver);
    return () => window.removeEventListener('pageshow', alVolver);
  }, []);
  if (!t) return null;

  async function tocar() {
    if (!pide) return;
    setError(null);
    setCerro(null);
    setOcupado(true);
    const s = await pide();
    // Se va con carga completa (R2): el botón sigue ocupado hasta que la página cambia.
    if (s.ir) return salirDeCompra(s.ir);
    if (s.recargar) return window.location.reload();
    setOcupado(false);
    setCerro(s.cerro ? { texto: s.cerro, en: despues } : null);
    setError(s.error ?? null);
    if (s.releer) router.refresh();
  }

  const falla = cerro?.texto ?? error;
  return (
    <>
      {boton ? (
        <AButton block loading={ocupado} failed={!!error} aria-describedby={error ? errorId : undefined} onClick={() => void tocar()} data-boton-resultado>
          {boton}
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

'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { CalendarCheck, FileText, LogOut, Pencil, X } from 'lucide-react';
import { AButton } from '@/components/alumna/button';
import { CERRAR_CIRCULO } from '@/components/alumna/cerrar-circulo';
import { Bloque } from '@/components/alumna/politicas/bloque';
import { ASheet, ASheetFooter, ASheetHeader, useASheetHeading } from '@/components/alumna/sheet';
import { useAlumnaSignOut } from '@/components/alumna/use-sign-out';
import { describedBy } from '@/lib/aria-campo';
import type { StudioContact } from '@/lib/alumna/contacto';
import type { TextoPendiente } from '@/lib/alumna/textos-pendientes';
import { NO_PUDIMOS_SALIR, valeDesde } from '@/lib/alumna/textos-ruta';
import { VENTANA_MQ } from '@/lib/breakpoints';
import { cn } from '@/lib/utils';
import { IconoArriba, MensajeError, Pie } from './textos-cuerpo';

/** `INTRODUCCION` de `src/lib/legal/fondos.ts` (ese archivo usa `node:crypto` y no entra al navegador). */
const INTRODUCCION = 'Introducción';
const SALIR_ERROR_ID = 'salir-error';
/** Las ventanas de /textos en tableta y computadora (bloque 14): 520 con 32 / 32 / 28 de relleno. */
const VENTANA = 'min-[600px]:max-lg:px-8 lg:px-8';

function Cambio() {
  return (
    <em className="flex shrink-0 items-center gap-[5px] text-[13px] font-medium text-em not-italic">
      <Pencil aria-hidden className="size-[15px]" strokeWidth={1.8} />
      Cambió
    </em>
  );
}

/** Una parte del texto (`.a6-txt section`, p6-linea.css:211-216): título 16/600 con «Cambió» a la derecha, y el texto 15/1.5. */
function Parte({ titulo, cambio, children }: { titulo?: string; cambio?: boolean; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5 py-4 text-[15px] leading-normal text-(--a-txt2) [&+&]:border-t [&+&]:border-(--a-hair) [&_ul]:gap-1.5">
      {titulo ? (
        <h3 className="flex items-center justify-between gap-3 text-[16px] leading-[1.3] font-semibold text-ink">
          {titulo}
          {cambio ? <Cambio /> : null}
        </h3>
      ) : null}
      {children}
    </section>
  );
}

/**
 * La cabeza de «Leer el texto completo» (`.p14c-lc`): en celular el título (24/1.15) a la izquierda con la fecha a 4 y la ✕
 * de 44 al final del renglón; en tableta y computadora el ícono de 56, el título al centro con la fecha a 6 y la ✕ en la
 * esquina, a 16 de arriba y de la derecha (44 en tableta, 40 en computadora). La ✕ se hunde al tocarla.
 */
function CabezaLeer({ titulo, fecha }: { titulo: string; fecha: string }) {
  const heading = useASheetHeading();
  return (
    <header className="flex shrink-0 items-start justify-between gap-3 text-left min-[600px]:flex-col min-[600px]:items-center min-[600px]:gap-3.5 min-[600px]:text-center">
      <IconoArriba icono={FileText} className="max-[600px]:hidden" />
      {/* La fecha, a 4 de tinta del título en celular y a 6 desde 600 (como el dibujo): el renglón del título de Young Serif ya
          trae 2 de aire, así que la separación es 2 y 4. */}
        <div className="flex min-w-0 flex-col gap-0.5 pt-1 min-[600px]:items-center min-[600px]:gap-1 min-[600px]:pt-0">
        <Dialog.Title ref={heading} tabIndex={-1} className="font-heading text-(length:--a-l-h2) leading-[1.15] text-ink outline-none">
          {titulo}
        </Dialog.Title>
        <Dialog.Description className="text-[15px] leading-[1.4] text-(--a-txt2)">{fecha}</Dialog.Description>
      </div>
      <Dialog.Close
        aria-label="Cerrar"
        className={cn(
          CERRAR_CIRCULO,
          'size-11 shrink-0 transition-[background-color,transform] duration-[160ms] active:scale-[.92] motion-reduce:active:scale-100',
          'min-[600px]:absolute min-[600px]:top-4 min-[600px]:right-4 min-[600px]:z-[2] lg:size-10',
        )}
      >
        <X aria-hidden className="size-[18px]" />
      </Dialog.Close>
    </header>
  );
}

/**
 * «Leer el texto completo» (bloque 14, C6): solo enseña, así que ✕ arriba y sin «Cerrar» (D-67). La hoja no rueda entera: el
 * título, la fecha y la ✕ se quedan quietos y el texto rueda debajo de una línea fina. En celular sube hasta 85 % (D-64) y baja
 * deslizando; desde 600, ventana de 520 al centro. El párrafo de entrada de Privacidad va primero, sin título; si es lo que
 * cambió, se llama «Introducción», como en la lista.
 */
export function HojaTextoCompleto({ texto, contacto, onClose }: { texto: TextoPendiente | null; contacto: StudioContact; onClose: () => void }) {
  const partes = new Set(texto?.partes ?? []);
  const introCambio = partes.has(INTRODUCCION);
  return (
    <ASheet
      open={!!texto}
      onClose={onClose}
      size="sm"
      className={cn('gap-3.5 overflow-hidden pb-0 min-[600px]:max-h-[calc(86dvh/var(--gv,1))] min-[600px]:gap-[18px]', VENTANA, 'min-[600px]:max-lg:pb-7 lg:pb-7')}
    >
      {texto ? (
        <>
          <CabezaLeer titulo={texto.titulo} fecha={valeDesde(texto.desde)} />
          {/* Lo que rueda, bajo la línea fina: 4 arriba, 14 antes de la tarjeta y 28 al final (en celular, más el área segura:
              la hoja va sin el suyo para que el texto llegue a la orilla). */}
          <div
            tabIndex={0}
            role="region"
            aria-label={texto.titulo}
            className="-mx-5 min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-(--a-hair) px-5 pt-1 pb-[calc(env(safe-area-inset-bottom)+28px)] [scrollbar-width:none] min-[600px]:pb-7 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-em min-[600px]:-mx-8 min-[600px]:px-8 [&::-webkit-scrollbar]:hidden"
          >
            {/* La tarjeta: 16 a los lados en celular (renglones de unas 48 letras) y 20 desde 600. */}
            <div className="mt-3.5 flex flex-col rounded-[24px] bg-(--a-card) px-4 py-1 text-left shadow-(--a-card-shadow) min-[600px]:px-5">
              {texto.texto.intro ? (
                introCambio ? (
                  <Parte titulo={INTRODUCCION} cambio>
                    <p>{texto.texto.intro}</p>
                  </Parte>
                ) : (
                  <Parte>
                    <p className="text-ink">{texto.texto.intro}</p>
                  </Parte>
                )
              ) : null}
              {texto.texto.secciones.map((s, i) => (
                <Parte key={i} titulo={s.titulo} cambio={partes.has(s.titulo)}>
                  {s.bloques.map((b, j) => (
                    <Bloque key={j} bloque={b} contacto={contacto} />
                  ))}
                </Parte>
              ))}
            </div>
          </div>
        </>
      ) : null}
    </ASheet>
  );
}

/** Desde 600 (tableta y computadora: ventana al centro). Las hojas se abren ya en el navegador; en el servidor, celular. */
function useVentana(): boolean {
  return useSyncExternalStore(
    (avisa) => {
      const mq = window.matchMedia(VENTANA_MQ);
      mq.addEventListener('change', avisa);
      return () => mq.removeEventListener('change', avisa);
    },
    () => window.matchMedia(VENTANA_MQ).matches,
    () => false,
  );
}

/**
 * «¿Salir por ahora?» (bloque 14, C5): «Ahora no» cierra su sesión (spec 10). Sin ✕: «Regresar a leerlos» es su negación
 * (D-67); baja deslizando, con Esc o tocando fuera. En celular, un renglón de apoyo (D-64): «Tus clases reservadas siguen en
 * pie.»; en tableta y computadora, los tres del dibujo, en ventana de 520 con los botones lado a lado. «Saliendo…»: un solo
 * botón apagado con su aro, sin negación, y el velo no cierra. Con error, el error toma el lugar de los renglones (D-54).
 */
export function HojaSalir({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { signOut, leaving, failed } = useAlumnaSignOut();
  const ventana = useVentana();
  // El botón que se toca se va: el foco pasa a «Saliendo…» y, si falla, a «Salir de mi cuenta» (no se cae a la página).
  const saliendo = useRef<HTMLButtonElement>(null);
  const salir = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (leaving) saliendo.current?.focus();
  }, [leaving]);
  useEffect(() => {
    if (failed) salir.current?.focus();
  }, [failed]);
  return (
    <ASheet open={open} onClose={leaving ? undefined : onClose} size="sm" className={VENTANA}>
      <ASheetHeader
        // El título a 24 también en computadora (`.b1-h>h2` del dibujo), como «Leer el texto completo»: la cabeza de las
        // hojas lo sube a 28 desde 1024.
        className="lg:[&_h2]:text-[24px]"
        center
        compact
        sinCerrar
        icon={<IconoArriba icono={LogOut} className="mb-0" />}
        title="¿Salir por ahora?"
        // En celular no va (D-64, un renglón): la descripción que dice el lector es el renglón que se ve (abajo).
        lead={failed || !ventana ? undefined : 'Para seguir usando tu app necesitamos que los aceptes.'}
        leadClassName="mt-0.5 text-[15px] leading-[1.4]"
      />
      {failed ? (
        <MensajeError id={SALIR_ERROR_ID}>{NO_PUDIMOS_SALIR}</MensajeError>
      ) : ventana ? (
        <div className="flex flex-col gap-2">
          <Pie icono={CalendarCheck}>Tus clases reservadas siguen en pie.</Pie>
          <Pie icono={FileText}>Al volver a entrar te los enseñamos otra vez.</Pie>
        </div>
      ) : (
        <Dialog.Description render={<div className="flex flex-col gap-2" />}>
          <Pie icono={CalendarCheck}>Tus clases reservadas siguen en pie.</Pie>
        </Dialog.Description>
      )}
      <ASheetFooter className="gap-2.5 pt-0.5 min-[600px]:flex-row-reverse min-[600px]:justify-center min-[600px]:gap-3">
        {leaving ? (
          // «Saliendo…» (`.p14c-va`): el botón de línea, apagado pero sin aclararse, con el aro de 18 en carbón (2 px; 20 % y carbón).
          <AButton ref={saliendo} variant="outline" aria-disabled aria-busy className="min-w-[230px] not-disabled:aria-busy:opacity-100 min-[600px]:min-w-0">
            <span aria-hidden className="size-[18px] animate-spin rounded-full border-2 border-ink/20 border-t-ink [animation-duration:.8s] motion-reduce:[animation-duration:2.4s]" />
            Saliendo…
          </AButton>
        ) : (
          <>
            <AButton className="min-w-[230px] min-[600px]:min-w-0" onClick={onClose}>
              Regresar a leerlos
            </AButton>
            <AButton ref={salir} variant="outline" className="min-w-[230px] min-[600px]:min-w-0" aria-describedby={describedBy(failed && SALIR_ERROR_ID)} onClick={() => void signOut()}>
              Salir de mi cuenta
            </AButton>
          </>
        )}
      </ASheetFooter>
    </ASheet>
  );
}

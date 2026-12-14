'use client';

import { CalendarCheck, FileText, LogOut, Pencil, TriangleAlert } from 'lucide-react';
import { AButton } from '@/components/alumna/button';
import { Bloque } from '@/components/alumna/politicas/bloque';
import { ASheet, ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import { useAlumnaSignOut } from '@/components/alumna/use-sign-out';
import { describedBy } from '@/lib/aria-campo';
import type { StudioContact } from '@/lib/alumna/contacto';
import type { TextoPendiente } from '@/lib/alumna/textos-pendientes';
import { valeDesde } from '@/lib/alumna/textos-ruta';
import { IconoArriba, Pie } from './textos-cuerpo';

/** `INTRODUCCION` de `src/lib/legal/fondos.ts` (ese archivo usa `node:crypto` y no entra al navegador). */
const INTRODUCCION = 'Introducción';
const SALIR_ERROR_ID = 'salir-error';

function Cambio() {
  return (
    <em className="flex shrink-0 items-center gap-[5px] text-[13px] font-medium text-em not-italic">
      <Pencil aria-hidden className="size-[15px]" strokeWidth={1.8} />
      Cambió
    </em>
  );
}

/** Una parte del texto (`.a6-txt section`, p6-linea.css:211-216): título 16/600 con «Cambió» a la derecha, y el texto 15/1.5. */
function Parte({ titulo, cambio, children }: { titulo: string; cambio: boolean; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5 py-4 text-[15px] leading-normal text-(--a-txt2) [&+&]:border-t [&+&]:border-(--a-hair) [&_ul]:gap-1.5">
      <h3 className="flex items-center justify-between gap-3 text-[16px] leading-[1.3] font-semibold text-ink">
        {titulo}
        {cambio ? <Cambio /> : null}
      </h3>
      {children}
    </section>
  );
}

/**
 * «Leer el texto completo» (textos6, estado `leer`): el ícono arriba, el título al centro con «Vale desde…» y el texto en
 * su tarjeta, con «Cambió» en las partes que cambiaron. Solo enseña: ✕ arriba y sin «Cerrar» abajo (D-67). En celular
 * llega a 85 % y baja deslizando; desde 600, ventana al centro (`ASheet`). La introducción (solo Privacidad la trae) no
 * está dibujada: va como su primera parte (apartado para Fable).
 */
export function HojaTextoCompleto({ texto, contacto, onClose }: { texto: TextoPendiente | null; contacto: StudioContact; onClose: () => void }) {
  const partes = new Set(texto?.partes ?? []);
  return (
    <ASheet open={!!texto} onClose={onClose} size="sm">
      {texto ? (
        <>
          <ASheetHeader center compact icon={<IconoArriba icono={FileText} className="mb-0" />} title={texto.titulo} lead={valeDesde(texto.desde)} leadClassName="mt-0.5 text-[15px] leading-[1.4]" />
          <div className="flex flex-col rounded-[24px] bg-(--a-card) px-5 py-1 text-left shadow-(--a-card-shadow)">
            {texto.texto.intro ? (
              <Parte titulo={INTRODUCCION} cambio={partes.has(INTRODUCCION)}>
                <p>{texto.texto.intro}</p>
              </Parte>
            ) : null}
            {texto.texto.secciones.map((s, i) => (
              <Parte key={i} titulo={s.titulo} cambio={partes.has(s.titulo)}>
                {s.bloques.map((b, j) => (
                  <Bloque key={j} bloque={b} contacto={contacto} />
                ))}
              </Parte>
            ))}
          </div>
        </>
      ) : null}
    </ASheet>
  );
}

/**
 * «¿Salir por ahora?» (textos6, estado `salir`): «Ahora no» cierra su sesión (spec 10). Sin ✕: «Regresar a leerlos» es su
 * negación (D-67); baja deslizando, con Esc o tocando fuera. Mientras sale, no hay salida. Los dos renglones de apoyo son
 * los del dibujo (D-64 pide uno en celular: apartado para Fable). En computadora, los botones lado a lado (`.d-seg-b`).
 * Con error (sin dibujo), el error toma el lugar de los renglones (D-54).
 */
export function HojaSalir({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { signOut, leaving, failed, message } = useAlumnaSignOut();
  return (
    <ASheet open={open} onClose={leaving ? undefined : onClose} size="sm">
      <ASheetHeader
        center
        compact
        sinCerrar
        icon={<IconoArriba icono={LogOut} className="mb-0" />}
        title="¿Salir por ahora?"
        lead="Para seguir usando tu app necesitamos que los aceptes."
        leadClassName="mt-0.5 text-[15px] leading-[1.4]"
      />
      {failed ? (
        <p id={SALIR_ERROR_ID} role="alert" className="flex items-start justify-center gap-2 self-center text-center text-[14px] leading-[1.4] font-medium text-em">
          <TriangleAlert aria-hidden className="size-5 shrink-0" strokeWidth={1.8} />
          <span>{message}</span>
        </p>
      ) : (
        <div className="flex flex-col gap-2.5">
          <Pie icono={CalendarCheck}>Tus clases reservadas siguen en pie.</Pie>
          <Pie icono={FileText}>Al volver a entrar te los enseñamos otra vez.</Pie>
        </div>
      )}
      <ASheetFooter className="gap-2.5 pt-0.5 lg:flex-row-reverse lg:justify-center lg:gap-3">
        <AButton className="min-w-[230px] lg:min-w-0" onClick={onClose} disabled={leaving}>
          Regresar a leerlos
        </AButton>
        <AButton
          variant="outline"
          className="min-w-[230px] lg:min-w-0"
          loading={leaving}
          failed={!!failed}
          aria-describedby={describedBy(failed && SALIR_ERROR_ID)}
          onClick={() => void signOut()}
        >
          Salir de mi cuenta
        </AButton>
      </ASheetFooter>
    </ASheet>
  );
}

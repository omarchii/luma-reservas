'use client';

/* eslint-disable @next/next/no-img-element -- la foto del estudio ya está recortada y comprimida (public/entrar), como en Entrar */
import { useAhora } from '@/app/panel/clases/use-reloj';
import { EYEBROW_CLASS } from '@/components/kit/page-head';
import type { Quien, SaludoBase, Saludo as DatosSaludo } from '@/lib/equipo/inicio/saludo';
import { fraseSaludo, sigueA, type FraseDia } from '@/lib/equipo/inicio/textos';
import { cn } from '@/lib/utils';

/** La misma foto del estudio que Entrar: horizontal y siempre la misma. De adorno: no dice nada que falte. */
const FOTO = '/entrar/estudio.webp';
const FOTO_CHICA = '/entrar/estudio-800.webp';

/**
 * La foto con la fecha, el saludo y la frase del día (spec 5.1; `banner`, libre-d.js:168-174). En celular, la foto baja de
 * 132 con las letras al centro y un velo parejo (`.d-ban.f-baja.ce`, libre-d.css:72-76, 423, 551-552, 585); en
 * computadora, la mediana de 184 con las letras abajo a la izquierda y el velo en degradado (libre-d.css:71, 78-80).
 */
export function Saludo({ saludo }: { saludo: SaludoBase & { quien: Quien; dia: FraseDia | null } }) {
  const { dia, quien } = saludo;
  const frase = dia && quien !== 'otro' ? { cel: fraseSaludo(dia, quien, 'cel'), pc: fraseSaludo(dia, quien, 'pc') } : null;
  return (
    // Capas en orden normal (sin z-index negativo): así los revisores de contraste ven que la letra va sobre la foto.
    <header className="rise relative isolate flex min-h-[8.25rem] items-center justify-center overflow-hidden rounded-card bg-hueso p-5 text-background lg:min-h-[11.5rem] lg:items-end lg:justify-start lg:px-8 lg:py-7">
      <img
        src={FOTO_CHICA}
        srcSet={`${FOTO_CHICA} 800w, ${FOTO} 2560w`}
        sizes="(width >= 64rem) 80vw, 100vw"
        alt=""
        fetchPriority="high"
        decoding="async"
        className="absolute inset-0 size-full object-cover object-[50%_40%]"
      />
      <div aria-hidden className="absolute inset-0 bg-ink/46 lg:bg-transparent lg:bg-linear-to-b/srgb lg:from-ink/20 lg:from-10% lg:to-ink/74" />
      {/* La sombra suave de la letra no está en el dibujo: sin ella, la fecha sobre las lámparas de la foto baja a 1.8:1. */}
      <div className="relative flex min-w-0 flex-col items-center gap-[0.3125rem] text-center [text-shadow:0_0_0.5rem_color-mix(in_srgb,var(--ink)_70%,transparent)] lg:items-start lg:gap-2 lg:text-left">
        <p className={cn(EYEBROW_CLASS, 'text-background')}>{saludo.fecha}</p>
        <h1 className="text-[1.75rem] leading-[1.1] tracking-[-.02em] lg:text-[2.5rem] lg:tracking-[-.025em]">
          {saludo.momento}, {saludo.nombre}.
        </h1>
        {frase && (
          <p className="text-[0.9375rem] leading-[1.45] lg:text-[1.0625rem]">
            {frase.cel === frase.pc ? (
              frase.pc
            ) : (
              <>
                <span className="lg:hidden">{frase.cel}</span>
                <span className="max-lg:hidden">{frase.pc}</span>
              </>
            )}
          </p>
        )}
      </div>
    </header>
  );
}

/**
 * El saludo del Inicio con la página abierta: «Sigue José a las 9:00» pasa a la siguiente en cuanto esa empieza, con el reloj
 * de Clases (`useAhora`; al pintar en el servidor y al hidratar, la hora de la lectura, `leido`). Lo demás de la frase no
 * cambia con la hora: lo pone al día la página al volver a leerse.
 */
export function SaludoDelDia({ saludo, leido }: { saludo: DatosSaludo; leido: number }) {
  const ahora = useAhora(leido);
  const dia = saludo.dia && { ...saludo.dia, sigue: sigueA(saludo.dia.siguen, ahora) };
  return <Saludo saludo={{ ...saludo, dia }} />;
}
